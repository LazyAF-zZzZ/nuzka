using System.Collections.ObjectModel;
using System.Text.Json.Nodes;
using System.Windows.Input;
using System.Windows.Media;
using RovOverlay.Desktop.Core;
using RovOverlay.Desktop.Models;
using RovOverlay.Desktop.Services;

namespace RovOverlay.Desktop.ViewModels;

// The parts of the Nuzka 4 shell that are new rather than re-hosted: the On air panel, the Home tiles, the Overlay
// page and Settings with its Hotkeys tab (docs/PLAN.md §3).

// One match in the On air panel: up next, or further down the queue.
public sealed class UpNextRow
{
    public UpNextRow(ReadyMatchInfo info, int place, Func<UpNextRow, Task> play)
    {
        Id = info.MatchId;
        BlueName = info.BlueName;
        RedName = info.RedName;
        BlueTag = Tag(info.BlueName);
        RedTag = Tag(info.RedName);
        Where = $"{info.TournamentName} · {info.MatchLabel}";
        MatchLabel = info.MatchLabel;
        Place = place;
        PutOnAirCommand = new AsyncRelayCommand(() => play(this));
    }

    public string Id { get; }
    public string BlueName { get; }
    public string RedName { get; }
    public string BlueTag { get; }
    public string RedTag { get; }
    public string Where { get; }
    public string MatchLabel { get; }
    public int Place { get; }
    public string Teams => $"{BlueName}  vs  {RedName}";
    public ICommand PutOnAirCommand { get; }

    // The badge letters when the panel has no logo to show: "Night Owls" → "NO", "Tigers" → "TI".
    public static string Tag(string name)
    {
        var words = name.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var tag = words.Length >= 2 ? $"{words[0][0]}{words[1][0]}" : name.Trim().Length >= 2 ? name.Trim()[..2] : name.Trim();
        return tag.ToUpperInvariant();
    }
}

public sealed record KeyHint(string Label, string Keys);

public sealed class OnAirPanelViewModel : ObservableObject
{
    private readonly AppServices _services;
    private readonly ShellViewModel _shell;
    private List<ReadyMatchInfo> _ready = new();
    private LiveInfo? _live;
    private UpNextRow? _upNext;
    private bool _loaded;
    private string _lastBackup = "—";

    public OnAirPanelViewModel(AppServices services, ShellViewModel shell)
    {
        _services = services;
        _shell = shell;
        services.DataChanged += change =>
        {
            if (change.Topic is "live" or "matches" or "tournaments" or "roster" or "teams") _ = LoadAsync();
        };
        services.ConnectionChanged += connected =>
        {
            if (connected) _ = LoadAsync();
        };
        services.StateUpdated += ReadShortcuts;
        services.SoundStatusChanged += _ => OnPropertyChanged(nameof(ObsStatusText));
        services.Obs.Changed += () =>
        {
            OnPropertyChanged(nameof(ObsStatusText));
            OnPropertyChanged(nameof(IsObsConnected));
        };
        UiMode.Changed += () =>
        {
            Rebuild();
            OnPropertyChanged(nameof(ShowShortcuts));
        };
        Loc.Instance.Changed += () =>
        {
            OnPropertyChanged(nameof(ObsStatusText));
            OnPropertyChanged(nameof(UpNextLabel));
            OnPropertyChanged(nameof(ServerLine));
            if (_lastState is { } state) ReadShortcuts(state);
        };
    }

    public ShellViewModel Shell => _shell;

    // From the draft graphics' own reports (S1): only a graphic OBS is showing counts. Until one has reported, it says
    // "Not checked" rather than guess: a green "connected" here would be a lie the operator relies on mid-event.
    // With obs-websocket connected (P5) it leads with that; the sound part still comes from the pages' own reports.
    public string ObsStatusText => _services.Obs.IsConnected ? Loc.T("OnAir.ObsConnected") + " · " + SoundText : SoundText;
    public bool IsObsConnected => _services.Obs.IsConnected;

    private string SoundText => _services.SoundStatus switch
    {
        { State: "on", ObsPages: [var page, ..] } => Loc.F("OnAir.SoundOn", Loc.T("Sound.Graphic." + page.TrimStart('/'))),
        { State: "double" } => Loc.T("OnAir.SoundDouble"),
        { GraphicsInObs: true } => Loc.T("OnAir.InObsNoSound"),
        { BrowserTabs: > 0 } or { Inactive: > 0 } => Loc.T("OnAir.SoundNone"),
        _ => Loc.T("OnAir.ObsNotChecked")
    };

    public UpNextRow? UpNext { get => _upNext; private set => Set(ref _upNext, value); }
    public ObservableCollection<UpNextRow> ComingUp { get; } = new();
    public ObservableCollection<KeyHint> Shortcuts { get; } = new();

    public bool HasUpNext => UpNext is not null;
    public bool NothingUpNext => _loaded && UpNext is null;
    public bool HasComingUp => ComingUp.Count > 0;
    public bool ShowShortcuts => UiMode.IsPro && Shortcuts.Count > 0;
    public bool IsMatchLive => _live?.MatchId is not null && _live.Winner is null;

    public string UpNextLabel => UpNext is null ? "" : Loc.F("OnAir.UpNext", UpNext.MatchLabel);

    public string ServerLine => Loc.F("OnAir.Server", _services.Backend.BaseUri.Port, _lastBackup);

    private async Task LoadAsync()
    {
        try
        {
            _live = (await _services.Api.GetAsync<LiveResponse>("/api/live-match")).Live;
            _ready = (await _services.Api.GetAsync<ReadyMatchesReply>("/api/ready-matches")).Matches ?? new();
            var backups = (await _services.Api.GetAsync<AutoBackupList>("/api/backup/auto")).Backups;
            _lastBackup = backups.Count > 0
                ? DateTimeOffset.FromUnixTimeMilliseconds(backups.Max(b => b.At)).ToLocalTime().ToString("HH:mm", Loc.Instance.Culture)
                : "—";
        }
        catch
        {
            // Keep what is shown: the connection light already says when the server cannot be reached.
        }
        _loaded = true;
        Rebuild();
    }

    // Easy shows the next three, Pro the next five (docs/PLAN.md §3).
    private void Rebuild()
    {
        // The match on air already is not "up next".
        var queue = _ready.Where(m => m.MatchId != _live?.MatchId).ToList();
        UpNext = queue.Count > 0 ? new UpNextRow(queue[0], 1, PutOnAirAsync) : null;
        ComingUp.Clear();
        foreach (var (match, i) in queue.Skip(1).Take(UiMode.IsPro ? 5 : 3).Select((m, i) => (m, i)))
            ComingUp.Add(new UpNextRow(match, i + 2, PutOnAirAsync));
        OnPropertyChanged(nameof(HasUpNext));
        OnPropertyChanged(nameof(NothingUpNext));
        OnPropertyChanged(nameof(HasComingUp));
        OnPropertyChanged(nameof(IsMatchLive));
        OnPropertyChanged(nameof(UpNextLabel));
        OnPropertyChanged(nameof(ServerLine));
    }

    // Viewers see this at once, so it asks first while another match is still on air (docs/PLAN.md §3).
    private async Task PutOnAirAsync(UpNextRow row)
    {
        if (IsMatchLive && !Dialogs.Confirm(Loc.T("OnAir.ReplaceTitle"),
                [Loc.F("OnAir.ReplaceBody", _live?.MatchLabel ?? "", row.Teams)], Loc.T("OnAir.PutOnAir")))
            return;
        try
        {
            var reply = await _services.Api.PostAsync<GoLiveReply>($"/api/matches/{Uri.EscapeDataString(row.Id)}/live", null);
            Toasts.Info(Loc.F("Bracket.OnAir", reply.Live.GameNo ?? 1));
            _shell.NavigateTo("Live");
        }
        catch (Exception error)
        {
            Toasts.Error(error.Message);
        }
    }

    private JsonNode? _lastState;

    // Pro's shortcut box: four of the system-wide hotkeys, as the operator set them.
    private void ReadShortcuts(JsonNode state)
    {
        _lastState = state;
        var bindings = state["globalHotkeys"]?["bindings"];
        (string Action, string Label)[] shown =
        [
            ("bluePlus", "Hotkeys.BluePlus"), ("redPlus", "Hotkeys.RedPlus"),
            ("nextPhase", "Hotkeys.NextPhase"), ("toggleBanner", "Hotkeys.ToggleBanner")
        ];
        var hints = shown
            .Select(s => (s.Label, Binding: HotkeyBinding.From(bindings?[s.Action])))
            .Where(h => h.Binding is not null)
            .Select(h => new KeyHint(Loc.T(h.Label), h.Binding!.Label()))
            .ToList();
        if (hints.SequenceEqual(Shortcuts)) return;
        Shortcuts.Clear();
        foreach (var hint in hints) Shortcuts.Add(hint);
        OnPropertyChanged(nameof(ShowShortcuts));
    }
}

// Home: the event now playing, the setup ring, the graphics, the teams, the last result and the side stats, as tiles.
// Everything shown here is read from the server; nothing is worked out that the server does not already know,
// beyond counting what it returns.
public sealed class HomeDashboardViewModel : ObservableObject
{
    private static readonly Brush[] People =
    [
        (Brush)System.Windows.Application.Current.FindResource("ChartGreenBrush"),
        (Brush)System.Windows.Application.Current.FindResource("ChartMustardBrush"),
        (Brush)System.Windows.Application.Current.FindResource("ChartCoralBrush"),
        (Brush)System.Windows.Application.Current.FindResource("ChartNavyBrush")
    ];

    private readonly AppServices _services;
    private readonly ShellViewModel _shell;
    private Tournament? _event;
    private int _played;
    private int _total;
    private int _teamCount;
    private int _playerCount;
    private string? _lastResult;
    private string? _lastResultMeta;
    private int _games;
    private int _mostGames;
    private bool _loaded;
    private string _searchText = "";
    private SetupReply? _setup;

    public HomeDashboardViewModel(AppServices services, ShellViewModel shell)
    {
        _services = services;
        _shell = shell;
        NewEventCommand = new RelayCommand(() => OpenEvent(create: true));
        SearchCommand = new RelayCommand(() => OpenEvent(create: false));
        OpenEventCommand = new RelayCommand(() =>
        {
            if (_event is not null) shell.Open(new TournamentViewModel(services, shell, _event.Id));
            else OpenEvent(create: false);
        });
        OpenBracketCommand = new RelayCommand(() =>
        {
            if (_event is not null) shell.Open(new BracketViewModel(services, shell, _event.Id));
        });
        OpenTeamsCommand = new RelayCommand(() => shell.NavigateTo("Teams"));
        OpenOverlayCommand = new RelayCommand(() => shell.NavigateTo("Overlay"));
        OpenStatsCommand = new RelayCommand(() => shell.NavigateTo("Stats"));
        SetupNextCommand = new RelayCommand(OpenNextStep);
        TryDemoCommand = new AsyncRelayCommand(TryDemoAsync);
        RemoveDemoCommand = new AsyncRelayCommand(RemoveDemoAsync);

        services.DataChanged += change =>
        {
            if (change.Topic is "tournaments" or "roster" or "teams" or "matches" or "games" or "live") _ = LoadAsync();
        };
        services.ConnectionChanged += connected =>
        {
            if (connected) _ = LoadAsync();
        };
        // The ring's last step: a graphic reported from inside OBS (S1). Read again only when that is news.
        services.SoundStatusChanged += status =>
        {
            if (status.GraphicsInObs && _setup is { GraphicsInObs: not true }) _ = LoadAsync();
        };
        Loc.Instance.Changed += NotifyAll;
        _ = LoadAsync();
    }

    public ICommand NewEventCommand { get; }
    public ICommand SearchCommand { get; }
    public ICommand OpenEventCommand { get; }
    public ICommand OpenBracketCommand { get; }
    public ICommand OpenTeamsCommand { get; }
    public ICommand OpenOverlayCommand { get; }
    public ICommand OpenStatsCommand { get; }
    public ICommand SetupNextCommand { get; }
    public ICommand TryDemoCommand { get; }
    public ICommand RemoveDemoCommand { get; }

    // Home is kept while other screens are open; a look picked on the Overlay screen shows when Home is shown again.
    public void Refresh() => _ = LoadAsync();

    public string SearchText { get => _searchText; set => Set(ref _searchText, value); }

    // ---- the event now playing ----
    public bool HasEvent => _event is not null;
    public bool NoEvent => _loaded && _event is null;
    public string EventName => _event?.Name ?? "";
    public string EventMeta => _event is null ? "" : Loc.F("HomeN.EventMeta", _event.TeamCount, _event.BestOf, Loc.T("Format." + _event.Format));
    public string PlayedText => Loc.F("Tour.Played", _played, _total);
    public double PlayedShare => _total == 0 ? 0 : (double)_played / _total;
    public string PlayedPercent => $"{Math.Round(PlayedShare * 100)}%";
    public string PlayedFraction => $"{_played} / {_total}";

    // ---- teams ----
    public string TeamCountText => _teamCount.ToString();
    public string TeamsMeta => Loc.F("HomeN.TeamsMeta", _teamCount, _playerCount);
    public string TeamsFigure => $"{_teamCount} · {_playerCount}";
    public IReadOnlyList<Brush> PeopleIcons => Enumerable.Range(0, Math.Min(_teamCount, 8)).Select(i => People[i % People.Length]).ToList();

    // ---- graphics ----
    public string GraphicsMeta => Loc.F("HomeN.GraphicsMeta", _shell.ObsSources.Count);

    // ---- last result and games ----
    // No blue-vs-red figure: a game's winner is stored by team, and the side swap is only on screen.
    public bool HasResult => _lastResult is not null;
    public string LastResult => _lastResult ?? Loc.T("HomeN.NoResult");
    public string LastResultMeta => _lastResultMeta ?? "";
    public bool HasGames => _games > 0;
    public double GamesShare => _mostGames == 0 ? 0 : (double)_games / _mostGames;
    public string GamesText => HasGames ? Loc.F("HomeN.GamesText", _games) : Loc.T("HomeN.NoGames");
    public string GamesLegend => Loc.F("HomeN.GamesLegend", _games, _mostGames);
    public string GamesFigure => _games.ToString();

    // ---- the setup ring (GET /api/setup): event made → teams added → look picked → graphics in OBS ----
    // The server decides each step; this only counts them and names the first one left.
    public int SetupDone => _setup is null ? 0 : new[] { _setup.EventMade, _setup.TeamsAdded, _setup.LookPicked, _setup.GraphicsInObs == true }.Count(b => b);
    public string SetupCount => Loc.F("Setup.Count", SetupDone);
    public string SetupName => Loc.F("Setup.Name", SetupDone);
    public IReadOnlyList<SetupStep> SetupSteps => _setup is null ? [] :
    [
        new(Loc.T("Setup.StepEvent"), _setup.EventMade, null),
        new(Loc.T("Setup.StepTeams"), _setup.TeamsAdded, null),
        new(Loc.T("Setup.StepLook"), _setup.LookPicked, null),
        // Nothing can see OBS yet, so the step says so instead of a tick or a cross.
        new(Loc.T("Setup.StepObs"), _setup.GraphicsInObs == true, _setup.GraphicsInObs is null ? Loc.T("Setup.NotChecked") : null)
    ];
    public string SetupNext => NextStep switch
    {
        "event" => Loc.T("Setup.NextEvent"),
        "teams" => Loc.T("Setup.NextTeams"),
        "look" => Loc.T("Setup.NextLook"),
        "obs" => Loc.T("Setup.NextObs"),
        _ => Loc.T("Setup.AllDone")
    };
    public bool HasDemo => _setup?.Demo is not null;
    // Offered to someone who has no event yet; once a real event exists, it would only add noise.
    public bool CanTryDemo => _setup is not null && _setup.Demo is null && !_setup.EventMade;
    public string DemoText => _setup?.Demo is { } demo ? Loc.F("Setup.DemoLoaded", demo.Name) : "";

    private string? NextStep => _setup switch
    {
        null => null,
        { EventMade: false } => "event",
        { TeamsAdded: false } => "teams",
        { LookPicked: false } => "look",
        { GraphicsInObs: not true } => "obs",
        _ => null
    };

    private void OpenNextStep()
    {
        switch (NextStep)
        {
            case "event": OpenEvent(create: true); break;
            case "teams": OpenEventCommand.Execute(null); break; // teams join the event on its page (the backend counts the event's teams)
            case "look" or "obs": _shell.NavigateTo("Overlay"); break;
        }
    }

    private async Task TryDemoAsync()
    {
        try
        {
            await _services.Api.PostAsync<JsonNode>("/api/demo", null);
            Toasts.Info(Loc.T("Setup.DemoMade"));
        }
        catch (Exception error)
        {
            Toasts.Error(error.Message);
        }
        await LoadAsync();
    }

    private async Task RemoveDemoAsync()
    {
        if (_setup?.Demo is not { } demo) return;
        if (!Dialogs.Confirm(Loc.T("Setup.RemoveTitle"), [Loc.F("Setup.RemoveBody", demo.Name, demo.Teams)],
                Loc.T("Setup.RemoveDemo"), danger: true))
            return;
        try
        {
            await _services.Api.DeleteAsync<JsonNode>("/api/demo");
            Toasts.Info(Loc.T("Setup.DemoRemoved"));
        }
        catch (Exception error)
        {
            Toasts.Error(error.Message);
        }
        await LoadAsync();
    }

    // Pro's results table: the event's finished series, newest first.
    public ObservableCollection<ResultRow> Results { get; } = new();
    public bool HasResults => Results.Count > 0;

    private void OpenEvent(bool create)
    {
        _shell.NavigateTo("Event");
        if (_shell.CurrentPage is not HomeViewModel events) return;
        if (create) events.IsCreating = true;
        else events.SearchText = SearchText.Trim();
    }

    private async Task LoadAsync()
    {
        // Built apart and swapped in at the end: two loads can overlap and must not both fill the table.
        List<ResultRow>? rows = null;
        try
        {
            _setup = await _services.Api.GetAsync<SetupReply>("/api/setup");
            var tournaments = (await _services.Api.GetAsync<TournamentList>("/api/tournaments")).Tournaments ?? new();
            var live = (await _services.Api.GetAsync<LiveResponse>("/api/live-match")).Live;
            // The event on air, else the newest one still running, else the newest of all.
            _event = tournaments.FirstOrDefault(t => t.Id == live?.TournamentId)
                     ?? tournaments.Where(t => t.Status == "active").MaxBy(t => t.UpdatedAt)
                     ?? tournaments.MaxBy(t => t.UpdatedAt);

            var teams = (await _services.Api.GetAsync<TeamList>("/api/teams")).Teams ?? new();
            _teamCount = teams.Count;
            _playerCount = teams.Sum(t => t.Players?.Count(p => !string.IsNullOrWhiteSpace(p.Name)) ?? 0);

            _played = _total = _games = _mostGames = 0;
            _lastResult = _lastResultMeta = null;
            rows = new List<ResultRow>();
            if (_event is not null)
            {
                var id = Uri.EscapeDataString(_event.Id);
                var matches = (await _services.Api.GetAsync<BracketMatchList>($"/api/tournaments/{id}/matches")).Matches ?? new();
                _total = matches.Count(m => !m.IsBye);
                _played = matches.Count(m => !m.IsBye && m.Status == "complete");

                var real = matches.Where(m => !m.IsBye).ToList();
                _games = real.Sum(m => m.ScoreA + m.ScoreB);
                _mostGames = real.Sum(m => m.BestOf);

                // Finished series, the latest played first (store/standings.ts results()).
                var results = (await _services.Api.GetAsync<TournamentResults>($"/api/tournaments/{id}/results")).Series ?? new();
                rows.AddRange(results.Take(8).Select(ResultRow.From));
                if (rows.Count > 0)
                {
                    _lastResult = rows[0].Line;
                    _lastResultMeta = rows[0].Round;
                }
            }
        }
        catch
        {
            // Keep what is shown; the connection light already says when the server is away.
        }
        _loaded = true;
        if (rows is not null)
        {
            Results.Clear();
            foreach (var row in rows) Results.Add(row);
        }
        NotifyAll();
    }

    private void NotifyAll()
    {
        foreach (var name in new[]
                 {
                     nameof(HasEvent), nameof(NoEvent), nameof(EventName), nameof(EventMeta), nameof(PlayedText),
                     nameof(PlayedShare), nameof(PlayedPercent), nameof(PlayedFraction), nameof(TeamsFigure), nameof(TeamCountText), nameof(TeamsMeta), nameof(PeopleIcons),
                     nameof(GraphicsMeta), nameof(HasResult), nameof(LastResult), nameof(LastResultMeta), nameof(HasGames),
                     nameof(GamesShare), nameof(GamesText), nameof(GamesLegend), nameof(GamesFigure),
                     nameof(HasResults), nameof(SetupDone), nameof(SetupCount), nameof(SetupName), nameof(SetupSteps),
                     nameof(SetupNext), nameof(HasDemo), nameof(CanTryDemo), nameof(DemoText)
                 })
            OnPropertyChanged(name);
    }
}

// One finished series for Home: "Night Owls 2 – 0 Comets".
public sealed record ResultRow(string First, string Second, int FirstWins, int SecondWins, string Round)
{
    public string Score => $"{FirstWins} – {SecondWins}";
    public string Line => $"{First}  {Score}  {Second}";

    public static ResultRow From(FinishedSeries s)
    {
        var where = s.Bracket.Length == 1 ? Loc.F("HomeN.Group", s.Bracket.ToUpperInvariant()) : Loc.T("HomeN.Knockout");
        return new ResultRow(s.TeamA, s.TeamB, s.ScoreA, s.ScoreB, Loc.F("HomeN.Round", where, s.Round));
    }
}

// GET /api/setup (backend services/demo.ts). GraphicsInObs is null until a draft graphic has reported from inside OBS
// (S1), then true for good (setup.json remembers it).
public sealed record SetupReply(bool EventMade, bool TeamsAdded, bool LookPicked, bool? GraphicsInObs, DemoInfo? Demo);
public sealed record DemoInfo(string TournamentId, string Name, int Teams);

// One line under the ring: a tick when done; Note replaces the tick when the step cannot be checked yet.
public sealed record SetupStep(string Text, bool Done, string? Note)
{
    public string Mark => Done ? "✓" : "○";
}

public sealed record FinishedSeries(string MatchId, string Bracket, int Round, string TeamA, string TeamB, int ScoreA, int ScoreB);
public sealed record TournamentResults(List<FinishedSeries>? Series);

// Settings with Hotkeys as a tab of it (Hotkeys left the rail in Nuzka 4).
public sealed class SettingsHostViewModel : ObservableObject
{
    private string _tab = "general";

    public SettingsHostViewModel(AppServices services, ShellViewModel shell)
    {
        General = new SettingsViewModel(services, shell);
        Hotkeys = new HotkeysViewModel(services);
    }

    public SettingsViewModel General { get; }
    public HotkeysViewModel Hotkeys { get; }

    public string Tab
    {
        get => _tab;
        set
        {
            if (Set(ref _tab, value)) OnPropertyChanged(nameof(Current));
        }
    }

    public object Current => Tab == "hotkeys" ? Hotkeys : General;
}
