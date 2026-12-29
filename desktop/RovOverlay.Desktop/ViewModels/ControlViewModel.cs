using System.Collections.ObjectModel;
using System.Text.Json.Nodes;
using System.Windows.Input;
using RovOverlay.Desktop.Core;
using RovOverlay.Desktop.Models;
using RovOverlay.Desktop.Services;

namespace RovOverlay.Desktop.ViewModels;

// The Control Panel: the screen the operator drives the broadcast from.
//
// Everything here is a thin layer over the socket commands v2's control.js sent, so the
// overlays, the draft engine and the recorded drafts behave exactly as before. The
// server owns the state; this screen sends commands and redraws from "stateUpdate".
public sealed partial class ControlViewModel : ObservableObject
{
    private static readonly string[] SfxKeys = ["pick", "ban", "timer"];

    private readonly Debouncer _matchSave = new();
    private List<string> _heroes = [];
    private ControlState? _state;
    private string _tournament = "";
    private string _matchTitle = "";
    private bool _matchSaved;
    private int _lastFocusedPhase = int.MinValue;
    private string? _liveText;
    private string? _liveTournamentId;
    private readonly ShellViewModel _shell;
    private bool _showSetup = true;
    private bool _showSound;
    private bool _seriesOver;
    private string? _seriesMatchId;
    private ReadyMatchInfo? _nextMatch;

    public ControlViewModel(AppServices services, ShellViewModel shell)
    {
        Services = services;
        _shell = shell;
        Blue = new SideViewModel(this, "teamBlue");
        Red = new SideViewModel(this, "teamRed");
        foreach (var key in SfxKeys) SfxRows.Add(new SfxRow(this, key));
        Broadcast = new BroadcastViewModel((command, payload) => Emit(command, payload));

        OpenBracketCommand = new RelayCommand(OpenBracket);
        StartCommand = new RelayCommand(() => Emit("draftStart"));
        PauseCommand = new RelayCommand(() => Emit("draftPause"));
        ResumeCommand = new RelayCommand(() => Emit("draftResume"));
        TogglePauseCommand = new RelayCommand(TogglePause);
        NextCommand = new RelayCommand(() => Emit("draftNext"));
        PrevCommand = new RelayCommand(() => Emit("draftPrev"));
        ResetDraftCommand = new RelayCommand(() => Emit("draftReset"));
        UndoCommand = new RelayCommand(() => Emit("undo"));
        SwitchTeamsCommand = new RelayCommand(() =>
        {
            Emit("switchTeams");
            Toasts.Info(Loc.T("Control.TeamsSwitched"));
        });
        ClearAllCommand = new RelayCommand(ClearAll);
        ResetMatchCommand = new AsyncRelayCommand(ResetMatchAsync);
        SetSizeCommand = new RelayCommand(p => Emit("updateOverlaySize", new { size = p as string ?? "1080" }));
        ShowBannerCommand = new RelayCommand(() => Emit("setOverlayVisible", new { visible = true }));
        HideBannerCommand = new RelayCommand(() => Emit("setOverlayVisible", new { visible = false }));
        StepRoundCommand = new RelayCommand(p => Emit("stepRound", new { delta = p is "-1" ? -1 : 1 }));
        SwapPickCommand = new RelayCommand(p =>
        {
            if (p is HeroSlot slot) (slot.Team == "teamBlue" ? Blue : Red).SwapPick(slot);
        });
        ToggleSetupCommand = new RelayCommand(() => ShowSetup = !ShowSetup);
        ToggleSoundCommand = new RelayCommand(() => ShowSound = !ShowSound);
        // Live's sound card links to the same Sound screen as the Overlay studio (S1); the folder button lives there now.
        OpenSoundsFolderCommand = new RelayCommand(() => shell.Open(new SoundViewModel(services, shell)));
        PutNextOnAirCommand = new AsyncRelayCommand(PutNextOnAirAsync, () => _nextMatch is not null);

        services.StateUpdated += OnState;
        services.DataChanged += OnDataChanged;
        services.HotkeyFired += OnHotkeyFired;
        Loc.Instance.Changed += OnLanguageChanged;

        InitLive();
        _ = LoadAsync();
        if (services.LastState is not null) OnState(services.LastState);
    }

    public AppServices Services { get; }
    public SideViewModel Blue { get; }
    public SideViewModel Red { get; }
    // Scenes card: lower third, countdown, animated background.
    public BroadcastViewModel Broadcast { get; }
    public ObservableCollection<SeqBadge> Sequence { get; } = new();
    public ObservableCollection<SfxRow> SfxRows { get; } = new();
    public ObservableCollection<TeamChoice> Teams { get; } = new();
    public ObservableCollection<HintRow> Hints { get; } = new();

    public ICommand StartCommand { get; }
    public ICommand PauseCommand { get; }
    public ICommand ResumeCommand { get; }
    public ICommand TogglePauseCommand { get; }
    public ICommand NextCommand { get; }
    public ICommand PrevCommand { get; }
    public ICommand ResetDraftCommand { get; }
    public ICommand UndoCommand { get; }
    public ICommand SwitchTeamsCommand { get; }
    public ICommand ClearAllCommand { get; }
    public ICommand ResetMatchCommand { get; }
    public ICommand SetSizeCommand { get; }
    public ICommand ShowBannerCommand { get; }
    public ICommand HideBannerCommand { get; }
    public ICommand StepRoundCommand { get; }
    public ICommand SwapPickCommand { get; }
    public ICommand ToggleSetupCommand { get; }
    public ICommand ToggleSoundCommand { get; }
    public ICommand OpenSoundsFolderCommand { get; }
    public ICommand PutNextOnAirCommand { get; }

    // What the view says is being typed in right now, so a push from the server never
    // overwrites a field under the operator's hands.
    public Func<object, bool> IsEditing { get; set; } = _ => false;

    // ---- layout -----------------------------------------------------------

    // Team names, logos, nicknames and lanes are set once, before the draft. For the rest
    // of the game they only stand between the operator and the picks, so they fold away
    // by themselves when the draft starts. The toggle brings them back at any time, and
    // nothing folds while a field is being typed in: the fields keep their values either way.
    public bool ShowSetup { get => _showSetup; set => Set(ref _showSetup, value); }

    // Sound levels are set once per event and adjusted rarely. Folded by default so three
    // full-width sliders do not sit under the draft for the whole broadcast.
    public bool ShowSound { get => _showSound; set => Set(ref _showSound, value); }

    // ---- match info -------------------------------------------------------

    public string Tournament
    {
        get => _tournament;
        set
        {
            if (!Set(ref _tournament, value ?? "")) return;
            SaveMatchInfo();
        }
    }

    public string MatchTitle
    {
        get => _matchTitle;
        set
        {
            if (!Set(ref _matchTitle, value ?? "")) return;
            SaveMatchInfo();
        }
    }

    public string MatchSaveText => Loc.T(_matchSaved ? "Control.Saved" : "Control.AutoSaves");

    // "Saved" shows once the change has really gone out, not when it was typed.
    private void SaveMatchInfo() =>
        _matchSave.Run(() =>
        {
            if (Emit("updateMatchInfo", new { tournament = Tournament, title = MatchTitle })) FlashMatchSaved();
        });

    // Leaving a typed field sends it now. Waiting out the delay let the next state push (every second
    // while the draft clock runs) put the old text back, and the delayed send then sent that.
    public void FlushEdits()
    {
        _matchSave.Flush();
        Blue.FlushEdits();
        Red.FlushEdits();
    }

    private void FlashMatchSaved()
    {
        _matchSaved = true;
        OnPropertyChanged(nameof(MatchSaveText));
        var timer = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromSeconds(1.4) };
        timer.Tick += (_, _) =>
        {
            timer.Stop();
            _matchSaved = false;
            OnPropertyChanged(nameof(MatchSaveText));
        };
        timer.Start();
    }

    // ---- draft ------------------------------------------------------------

    public string PhaseLabel => _state is null || _state.DraftIdle ? Loc.T("Control.Ready") : _state.DraftLabel.ToUpperInvariant();
    public string TimerText => _state is null || _state.DraftIdle ? "--" : _state.Timer is { Length: > 0 } t ? t : "--";
    public bool IsUrgent => Seconds(TimerText) is > 0 and <= 10;
    // A finished draft sits one past the last phase, which showed as "Phase 17 / 16" -
    // a counter past its own total reads as a fault in the app.
    public string PhaseIndexText =>
        Loc.F("Control.PhaseN", Math.Clamp((_state?.DraftPhaseIndex ?? -1) + 1, 0, Sequence.Count), Sequence.Count);
    public bool IsRunning => _state?.DraftRunning == true;

    // One button that says what pressing it will do. Pause and resume were two buttons side
    // by side, and only one of them ever did anything at a given moment.
    public string PauseResumeText => Loc.T(IsRunning ? "Control.Pause" : "Control.Resume");

    public string StatusText
    {
        get
        {
            if (_state is null) return Loc.T("Control.Ready");
            var index = _state.DraftPhaseIndex;
            if (index < 0) return Loc.T("Control.Ready");
            if (index >= Sequence.Count && Sequence.Count > 0) return Loc.T("Control.Done");
            return $"{_state.DraftLabel} — {Loc.T(IsRunning ? "Control.Running" : "Control.Paused")}";
        }
    }

    public string RoundText => (_state?.Round ?? 1).ToString();
    public bool CanPrevRound => (_state?.Round ?? 1) > 1;
    public string? RoundNote => _state is { RoundsOnBoard: > 0 } s ? Loc.F("Control.RoundsOnBoard", s.RoundsOnBoard) : null;

    // Teams swap sides every game. The server does the swapping when the round changes;
    // this only switches it on or off, and the setting rides along in the overlay state.
    public bool SwapSidesEachRound
    {
        get => _state?.SwapSides != false;
        set
        {
            if (value == SwapSidesEachRound) return;
            Emit("setSwapSides", new { enabled = value });
        }
    }

    // The team tag badge on the draft overlay (the tag boxes sit beside each team name).
    public bool ShowTeamTags
    {
        get => _state?.ShowTags == true;
        set
        {
            if (value == ShowTeamTags) return;
            Emit("updateDraftShowTag", new { enabled = value });
        }
    }

    // ---- game over --------------------------------------------------------

    public bool SeriesOver { get => _seriesOver; private set => Set(ref _seriesOver, value); }
    public bool HasNextMatch => _nextMatch is not null;
    public string NextMatchText => _nextMatch is null
        ? Loc.T("Flow.NoNext")
        : Loc.F("Flow.Next", _nextMatch.BlueName, _nextMatch.RedName);

    // "PSG Esports win the series 2–1": the winner's score first, whichever side they are on.
    private string? _seriesResult;
    public string? SeriesResultText { get => _seriesResult; private set => Set(ref _seriesResult, value); }

    internal static string SideName(SideViewModel side) =>
        string.IsNullOrWhiteSpace(side.Name) ? Loc.T(side.IsBlue ? "Control.BlueTeam" : "Control.RedTeam") : side.Name;

    // The +1 beside a team's score: that team won the game.
    //
    // Ending a game used to be two separate actions with nothing on screen saying which
    // came first: add the point in the score box, then press the round arrow. Forget the
    // first and the game has no winner, so hero win rates quietly lose it; forget the
    // second and the next draft is written over the game just played. The server does
    // both in the right order, refuses to count a game twice, and says when the point
    // it just added won the series - so the winner is counted from the score, not chosen.
    //
    // No confirmation: the user asked for one press. A wrong press is fixed with the round
    // arrow and the score box, and the toast names the team so a slip is seen at once.
    internal async Task FinishGameAsync(string winner)
    {
        var name = SideName(winner == "blue" ? Blue : Red);

        FinishGameReply reply;
        try
        {
            reply = await Services.Api.PostAsync<FinishGameReply>("/api/live-match/finish", new { winner });
        }
        catch (ApiException error)
        {
            Toasts.Error(GameFlowText.FinishError(error.Code, error.Message));
            return;
        }

        ShowFinished(reply, name);
    }

    private void ShowFinished(FinishGameReply reply, string name)
    {
        var text = GameFlowText.Finished(reply, name);
        if (reply.SeriesOver)
        {
            SeriesResultText = text;
            _seriesMatchId = reply.Live.MatchId;
            _nextMatch = reply.NextMatch;
            SeriesOver = true;
            OnPropertyChanged(nameof(HasNextMatch));
            OnPropertyChanged(nameof(NextMatchText));
        }
        Toasts.Info(text);
    }

    // +1 and -1 pressed as system-wide keys from OBS. Same result as the buttons, so the
    // same bar: without this, the point that ends a series is recorded but the panel has
    // no SERIES OVER and no next match to put on air. Refusals are left to the hotkey host.
    private void OnHotkeyFired(HotkeyFiredEventArgs e)
    {
        switch (e.Action)
        {
            case "bluePlus" or "redPlus" when e.Reply.Finish is { } finish:
                ShowFinished(finish, SideName(e.Action == "bluePlus" ? Blue : Red));
                e.Handled = true;
                break;
            case "blueMinus" or "redMinus" when e.Reply.Undo is { } undo:
                ClearSeriesOver();
                Toasts.Info(GameFlowText.Undone(undo, SideName(e.Action == "blueMinus" ? Blue : Red)));
                e.Handled = true;
                break;
        }
    }

    // The -1 beside a team's score: take back the last game, the exact undo of +1.
    //
    // The server lowers the score through the same path as typing in the score box, so a
    // series that point had ended is reopened and its winner pulled back out of the next
    // bracket match, and it puts that game back on the board with its draft and sides. It
    // only ever undoes the most recent game: taking back an older one would renumber the
    // games, and the next draft would be written over a game that was really played.
    internal async Task UndoGameAsync(string side)
    {
        var name = SideName(side == "blue" ? Blue : Red);

        UndoGameReply reply;
        try
        {
            reply = await Services.Api.PostAsync<UndoGameReply>("/api/live-match/undo", new { side });
        }
        catch (ApiException error)
        {
            Toasts.Error(GameFlowText.UndoError(error.Code, error.Message));
            return;
        }

        // A reopened series is not over any more, and neither is anything else on this board.
        ClearSeriesOver();
        Toasts.Info(GameFlowText.Undone(reply, name));
    }

    // The next match goes on air from here, so the end of a series does not mean a trip to
    // the bracket and back.
    private async Task PutNextOnAirAsync()
    {
        if (_nextMatch is null) return;
        var reply = await Services.Api.PostAsync<GoLiveReply>($"/api/matches/{Uri.EscapeDataString(_nextMatch.MatchId)}/live", null);
        ClearSeriesOver();
        Toasts.Info(Loc.F("Bracket.OnAir", reply.Live.GameNo ?? 1));
    }

    private void ClearSeriesOver()
    {
        if (!SeriesOver && _nextMatch is null) return;
        _seriesMatchId = null;
        _nextMatch = null;
        SeriesResultText = null;
        SeriesOver = false;
        OnPropertyChanged(nameof(HasNextMatch));
        OnPropertyChanged(nameof(NextMatchText));
    }

    // ---- overlay switches -------------------------------------------------

    public bool Is1080 => (_state?.OverlaySize ?? "1080") == "1080";
    public bool Is1440 => _state?.OverlaySize == "1440";
    public bool BannerOn => _state?.OverlayVisible != false;

    // ---- live match -------------------------------------------------------

    public string? LiveText { get => _liveText; private set => Set(ref _liveText, value); }

    public bool HasLiveBracket => _liveTournamentId is not null;
    public ICommand OpenBracketCommand { get; }

    // The way back. Going on air from the bracket navigates here, which closes the pages
    // behind it, and an operator moves between the draft and the bracket all evening:
    // one game ends, the score goes in, the next match goes on air. Without this the trip
    // back is Home, the tournament, then the bracket, every single time.
    //
    // Opened on top of this panel rather than navigated to, so Esc and the mouse's back
    // button return to the draft exactly where it was.
    private void OpenBracket()
    {
        if (_liveTournamentId is null) return;
        _shell.Open(new BracketViewModel(Services, _shell, _liveTournamentId));
    }
    public bool HasLive => LiveText is not null;

    // ---- heroes -----------------------------------------------------------

    public string HeroIconUrl(string hero) => Services.Url($"/images/heroes-icons/{Uri.EscapeDataString(hero)}.png");

    // Exact name, then a name starting with what was typed, then any word of a name:
    // the same rule as v2, so muscle memory carries over.
    public string? ResolveHero(string typed)
    {
        var lower = typed.Trim().ToLowerInvariant();
        if (lower.Length == 0) return null;
        return _heroes.FirstOrDefault(h => h.ToLowerInvariant() == lower)
               ?? _heroes.FirstOrDefault(h => h.ToLowerInvariant().StartsWith(lower))
               ?? _heroes.FirstOrDefault(h => StartsWithAnyWord(h, lower));
    }

    public IEnumerable<string> MatchHeroes(string query, string exceptSlotId)
    {
        var taken = TakenHeroes(exceptSlotId);
        var available = _heroes.Where(h => !taken.Contains(h)).ToList();
        var lower = query.Trim().ToLowerInvariant();
        if (lower.Length == 0) return available;

        var prefix = available.Where(h => h.ToLowerInvariant().StartsWith(lower));
        var word = available.Where(h => !h.ToLowerInvariant().StartsWith(lower) && StartsWithAnyWord(h, lower));
        return prefix.Concat(word);
    }

    public bool IsTaken(string hero, string exceptSlotId) => TakenHeroes(exceptSlotId).Contains(hero);

    private HashSet<string> TakenHeroes(string exceptSlotId)
    {
        var taken = new HashSet<string>();
        foreach (var slot in AllSlots())
        {
            if (slot.SlotId == exceptSlotId || slot.Hero is null) continue;
            taken.Add(slot.Hero);
        }
        return taken;
    }

    private static bool StartsWithAnyWord(string hero, string lower) =>
        hero.ToLowerInvariant().Split(' ', StringSplitOptions.RemoveEmptyEntries).Any(word => word.StartsWith(lower));

    private IEnumerable<HeroSlot> AllSlots() =>
        Blue.Picks.Concat(Blue.Bans).Concat(Red.Picks).Concat(Red.Bans);

    public void SendHero(HeroSlot slot, string? hero) =>
        Emit(slot.IsBan ? "updateBan" : "updatePick", new { team = slot.Team, index = slot.Index, hero });

    // ยืนยันพิค: overlay เล่นเสียงและอนิเมชันตอนนี้ และเฟสดราฟต์ถึงจะเดินต่อ
    // Easy: Enter twice in the hero box confirms the whole turn, like its Confirm button. Pro keeps one ✓ per slot.
    public void ConfirmPick(HeroSlot slot)
    {
        if (!UiMode.IsPro && slot.IsActive) ConfirmTurn();
        else Emit("confirmPick", new { team = slot.Team, index = slot.Index });
    }

    // ---- wiring -----------------------------------------------------------

    private DateTime _offlineToastAt;

    // False, with a short toast, while the socket reconnects: the command would otherwise vanish while
    // the field said "Saved" and the next push put the old value back.
    public bool Emit(string command, object? payload = null)
    {
        if (Services.Socket is { IsConnected: true } socket)
        {
            _ = socket.EmitAsync(command, payload);
            return true;
        }
        // One toast for a burst: leaving a field can flush several sends at once.
        if (DateTime.UtcNow - _offlineToastAt > TimeSpan.FromSeconds(2))
        {
            _offlineToastAt = DateTime.UtcNow;
            Toasts.Error(Loc.T("Control.NotConnected"));
        }
        return false;
    }

    private async Task LoadAsync()
    {
        try
        {
            _heroes = (await Services.Api.GetAsync<HeroesReply>("/api/heroes")).Heroes ?? [];
        }
        catch (Exception error)
        {
            Toasts.Error(error.Message);
        }

        try
        {
            var sequence = (await Services.Api.GetAsync<DraftSequenceReply>("/api/draft-sequence")).Sequence ?? [];
            Sequence.Clear();
            for (var i = 0; i < sequence.Count; i++) Sequence.Add(new SeqBadge(sequence[i].Label, i));
            OnPropertyChanged(nameof(PhaseIndexText));
        }
        catch (Exception error)
        {
            Toasts.Error(error.Message);
        }

        if (Services.LastState is null)
        {
            try { OnState(JsonNode.Parse(await Services.Api.GetTextAsync("/api/state"))!); }
            catch { /* the next stateUpdate will bring it */ }
        }

        await LoadTeamsAsync();
        await RefreshLiveAsync();
    }

    private async Task LoadTeamsAsync()
    {
        try
        {
            var teams = (await Services.Api.GetAsync<TeamList>("/api/teams")).Teams ?? [];
            Teams.Clear();
            foreach (var team in teams)
                Teams.Add(new TeamChoice(team.Id, string.IsNullOrWhiteSpace(team.Tag) ? team.Name : $"{team.Name} ({team.Tag})"));
        }
        catch
        {
            // No registry list is a missing convenience, not a broken panel.
        }
    }

    private async Task RefreshLiveAsync()
    {
        try
        {
            var live = (await Services.Api.GetAsync<LiveResponse>("/api/live-match")).Live;
            _liveTournamentId = live.MatchId is null ? null : live.TournamentId;
            OnPropertyChanged(nameof(HasLiveBracket));
            LiveText = live.MatchId is null
                ? null
                : live.GameNo is int game
                    ? Loc.F("Live.Match", live.TournamentName ?? "", live.MatchLabel ?? "", game)
                    : Loc.F("Live.MatchNoGame", live.TournamentName ?? "", live.MatchLabel ?? "");
            OnPropertyChanged(nameof(HasLive));

            // "Series over" belongs to the match that just finished. Once anything else is on
            // air - from here, the bracket, Home, or a reset - it no longer describes the board.
            if (SeriesOver && live.MatchId != _seriesMatchId) ClearSeriesOver();
        }
        catch
        {
            // Leave the bar as it was.
        }
    }

    private void OnDataChanged(DataChange change)
    {
        if (change.Topic == "teams") _ = LoadTeamsAsync();
        if (change.Topic is "live" or "games" or "matches") _ = RefreshLiveAsync();
        // A hero added or removed in Settings (B3): the picker searches the new list.
        if (change.Topic == "heroes") _ = ReloadHeroesAsync();
    }

    private async Task ReloadHeroesAsync()
    {
        try { _heroes = (await Services.Api.GetAsync<HeroesReply>("/api/heroes")).Heroes ?? []; }
        catch { /* the old list stays; the next change or a restart reads it again */ }
    }

    private void OnState(JsonNode node)
    {
        var state = ControlState.From(node);
        var previous = _state;
        _state = state;

        // The draft just started: the set-up fields have done their job. Only on that edge,
        // so an operator who opens them again mid-draft is not overruled on the next update.
        if (previous is not null && previous.DraftPhaseIndex < 0 && state.DraftPhaseIndex >= 0) ShowSetup = false;

        if (!IsEditing(this))
        {
            if (state.Tournament != _tournament)
            {
                _tournament = state.Tournament;
                OnPropertyChanged(nameof(Tournament));
            }
            if (state.MatchTitle != _matchTitle)
            {
                _matchTitle = state.MatchTitle;
                OnPropertyChanged(nameof(MatchTitle));
            }
        }

        Blue.Apply(state.Blue, IsEditing);
        Red.Apply(state.Red, IsEditing);

        var active = state.ActiveSlots.ToHashSet();
        foreach (var slot in AllSlots()) slot.IsActive = active.Contains(slot.SlotId);

        for (var i = 0; i < Sequence.Count; i++)
        {
            Sequence[i].IsCurrent = i == state.DraftPhaseIndex;
            Sequence[i].IsDone = i < state.DraftPhaseIndex;
        }

        foreach (var row in SfxRows)
        {
            if (state.Sfx.TryGetValue(row.Key, out var level)) row.Apply(level);
        }

        Broadcast.Apply(state.Broadcast);

        BuildHints(state);

        foreach (var name in new[]
                 {
                     nameof(PhaseLabel), nameof(TimerText), nameof(IsUrgent), nameof(PhaseIndexText), nameof(IsRunning),
                     nameof(PauseResumeText), nameof(StatusText), nameof(RoundText), nameof(CanPrevRound), nameof(RoundNote),
                     nameof(SwapSidesEachRound), nameof(ShowTeamTags), nameof(Is1080), nameof(Is1440), nameof(BannerOn)
                 })
            OnPropertyChanged(name);

        ApplyLive(state);

        // When the draft moves on, put the cursor in the slot it is waiting for.
        if (state.DraftPhaseIndex != _lastFocusedPhase)
        {
            _lastFocusedPhase = state.DraftPhaseIndex;
            FocusActiveSlot(state);
        }
    }

    private void FocusActiveSlot(ControlState state)
    {
        if (state.ActiveSlots.Count == 0) return;
        var slots = AllSlots().Where(s => state.ActiveSlots.Contains(s.SlotId)).ToList();
        if (slots.Count == 0) return;
        (slots.FirstOrDefault(s => s.Hero is null) ?? slots[0]).RequestFocus();
    }

    private void BuildHints(ControlState state)
    {
        Hints.Clear();
        Hints.Add(new HintRow("Enter", Loc.T("Control.HintConfirm")));
        Hints.Add(new HintRow("Esc", Loc.T("Control.HintEscape")));
        foreach (var (action, label) in new[]
                 {
                     ("toggleBanner", "Control.HintBanner"), ("pauseResume", "Control.HintPause"),
                     ("prevPhase", "Control.HintPrev"), ("nextPhase", "Control.HintNext"), ("undo", "Control.HintUndo")
                 })
        {
            if (state.Hotkeys.TryGetValue(action, out var binding)) Hints.Add(new HintRow(binding.Label(), Loc.T(label)));
        }
    }

    public HotkeyBinding? Binding(string action) =>
        _state?.Hotkeys.TryGetValue(action, out var binding) == true ? binding : HotkeyBinding.Defaults.GetValueOrDefault(action);

    public void ToggleBanner() => Emit("setOverlayVisible");
    public void TogglePause()
    {
        if (IsRunning) Emit("draftPause");
        else Emit("draftResume");
    }

    public void TestSound(string key, double volume)
    {
        _ = TestSoundAsync(key, volume);
    }

    private async Task TestSoundAsync(string key, double volume)
    {
        try
        {
            var sounds = await Services.Api.GetAsync<SoundsReply>("/api/sounds");
            if (sounds.Sounds is null || !sounds.Sounds.TryGetValue(key, out var found))
            {
                Toasts.Error(Loc.F("Sfx.Missing", key));
                return;
            }
            SoundTest.Play(new Uri(Services.Url(found.Url)), volume);
        }
        catch (Exception error)
        {
            Toasts.Error(error.Message);
        }
    }

    private void ClearAll()
    {
        var ok = Dialogs.Confirm(Loc.T("Control.ClearTitle"), [Loc.T("Control.ClearBody")], Loc.T("Control.Clear"), danger: true);
        if (!ok) return;
        Emit("clearAll");
        Toasts.Info(Loc.T("Control.Cleared"));
    }

    private async Task ResetMatchAsync()
    {
        var ok = Dialogs.Confirm(Loc.T("Control.ResetTitle"), [Loc.T("Control.ResetBody")], Loc.T("Control.Reset"), danger: true);
        if (!ok) return;
        await Services.Api.PostAsync<OkReply>("/api/reset-state", null);
        Toasts.Info(Loc.T("Control.ResetDone"));
    }

    private static int Seconds(string timer)
    {
        var parts = timer.Split(':');
        if (parts.Length == 2 && int.TryParse(parts[0], out var m) && int.TryParse(parts[1], out var s)) return m * 60 + s;
        return int.TryParse(timer, out var only) ? only : 0;
    }

    private void OnLanguageChanged()
    {
        Blue.RefreshText();
        Red.RefreshText();
        foreach (var row in SfxRows) row.RefreshText();
        if (_state is not null) BuildHints(_state);
        RefreshLiveText();
        foreach (var name in new[]
                 {
                     nameof(PhaseLabel), nameof(PhaseIndexText), nameof(StatusText), nameof(RoundNote),
                     nameof(MatchSaveText), nameof(PauseResumeText), nameof(NextMatchText)
                 })
            OnPropertyChanged(name);
        _ = RefreshLiveAsync();
    }
}

public sealed record HeroesReply(List<string>? Heroes);
public sealed record DraftPhaseInfo(string Label, int Seconds, List<string>? Slots);
public sealed record DraftSequenceReply(List<DraftPhaseInfo>? Sequence);
public sealed record FoundSound(string File, string Url, long Bytes, string? Source);
public sealed record SoundsReply(string? Dir, Dictionary<string, FoundSound>? Sounds);
