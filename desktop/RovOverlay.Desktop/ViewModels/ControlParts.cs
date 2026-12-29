using System.Collections.ObjectModel;
using System.Windows.Input;
using RovOverlay.Desktop.Core;
using RovOverlay.Desktop.Models;
using RovOverlay.Desktop.Services;

namespace RovOverlay.Desktop.ViewModels;

public sealed record HeroSuggestion(string Name, string IconUrl);

// One hero box: a pick or a ban. Typing filters the hero list, Enter or a click
// commits, and the box refuses a hero already taken elsewhere on the board.
public sealed class HeroSlot : ObservableObject
{
    private readonly ControlViewModel _owner;
    private string _text = "";
    private string? _hero;
    private bool _isActive;
    private bool _isOpen;
    private int _highlight = -1;

    public HeroSlot(ControlViewModel owner, string team, string kind, int index)
    {
        _owner = owner;
        Team = team;
        Kind = kind;                       // "Pick" or "Ban"
        Index = index;
        SlotId = $"{(team == "teamBlue" ? "blue" : "red")}{kind}{index}";
        ClearCommand = new RelayCommand(() =>
        {
            Text = "";
            Commit(preferMatch: true);
        });
        ChooseCommand = new RelayCommand(p =>
        {
            if (p is HeroSuggestion suggestion) Choose(suggestion);
        });
    }

    public string Team { get; }
    public string Kind { get; }
    public int Index { get; }
    // Worked out each time, so a language switch reaches the hero box's placeholder (RefreshText).
    public string Label => Loc.F(IsBan ? "Control.BanN" : "Control.PickN", Index + 1);
    public string SlotId { get; }
    public bool IsBan => Kind == "Ban";
    public ICommand ClearCommand { get; }
    public ICommand ChooseCommand { get; }

    public ObservableCollection<HeroSuggestion> Suggestions { get; } = new();

    // Raised when the draft moves to this slot, so the view can put the cursor here.
    public event Action? FocusRequested;

    public string Text
    {
        get => _text;
        set => Set(ref _text, value ?? "");
    }

    public string? Hero
    {
        get => _hero;
        private set
        {
            if (!Set(ref _hero, value)) return;
            OnPropertyChanged(nameof(IconUrl));
            OnPropertyChanged(nameof(HasHero));
            OnPropertyChanged(nameof(ChipText));
        }
    }

    public string? IconUrl => Hero is null ? null : _owner.HeroIconUrl(Hero);
    public bool HasHero => Hero is not null;

    // เลือกไว้แล้วแต่ยังไม่ยืนยัน
    //
    // ผู้ใช้ขอมา: ระหว่างที่ทีมสลับตัวกันไปมา อยากให้ภาพขึ้นจอตามได้เลย
    // แต่เสียงกับอนิเมชันของการพิคต้องรอจนกดยืนยัน เพราะนั่นคือจังหวะที่ล็อกจริง
    private bool _isPending;
    private ICommand? _confirm;

    public bool IsPending
    {
        get => _isPending;
        private set { if (Set(ref _isPending, value)) OnPropertyChanged(nameof(ChipText)); }
    }

    // Enter in the hero box a second time, once the chosen hero is in and waiting: lock it in (Confirm).
    public bool ConfirmOnEnter()
    {
        if (IsOpen || !IsPending || Hero is null || !string.Equals(Text.Trim(), Hero, StringComparison.OrdinalIgnoreCase)) return false;
        _owner.ConfirmPick(this);
        return true;
    }

    public ICommand ConfirmCommand => _confirm ??= new RelayCommand(() => _owner.ConfirmPick(this));

    // The slot the draft is waiting on right now.
    public bool IsActive
    {
        get => _isActive;
        set { if (Set(ref _isActive, value)) OnPropertyChanged(nameof(ChipText)); }
    }

    // Easy's tap-to-swap: this pick was tapped first and waits for the second tap (P5).
    private bool _isArmed;
    public bool IsArmed { get => _isArmed; set => Set(ref _isArmed, value); }

    // What Easy's hero chip says: the hero, "Picking…" while the draft waits on it, else "Not yet". A pick waiting for
    // Confirm says so in words as well as with its outline (never colour alone).
    public string ChipText => Hero is { } hero
        ? (IsPending ? Loc.F("Live.NotConfirmed", hero) : hero)
        : Loc.T(IsActive ? "Live.Picking" : "Live.NotYet");

    public void RefreshText()
    {
        OnPropertyChanged(nameof(Label));
        OnPropertyChanged(nameof(ChipText));
    }

    public bool IsOpen { get => _isOpen; set => Set(ref _isOpen, value); }

    public int Highlight
    {
        get => _highlight;
        set => Set(ref _highlight, value);
    }

    // Called when the server's state arrives: never fights what is being typed.
    // pending มีความหมายเฉพาะกับพิค แบนไม่มีขั้นยืนยัน จึงปล่อยค่าเริ่มต้นไว้
    public void Apply(string? hero, bool editing, bool pending = false)
    {
        // A focused box still showing the old hero has not been typed in, so it follows the server too. Otherwise a pick
        // that arrives while the cursor waits in the empty box (Easy's one hero box always has it) stays invisible there,
        // and leaving the box (a click on Confirm) committed the empty text and cleared the pick (found in P5).
        var untouched = Text == (_hero ?? "");
        Hero = hero;
        IsPending = pending;
        if (!editing || untouched) Text = hero ?? "";
    }

    public void OpenSuggestions()
    {
        var matches = _owner.MatchHeroes(Text, SlotId);
        Suggestions.Clear();
        foreach (var name in matches.Take(200)) Suggestions.Add(new HeroSuggestion(name, _owner.HeroIconUrl(name)));
        Highlight = Suggestions.Count > 0 ? 0 : -1;
        IsOpen = Suggestions.Count > 0;
    }

    public void Close()
    {
        IsOpen = false;
        Highlight = -1;
    }

    public void Move(int step)
    {
        if (!IsOpen || Suggestions.Count == 0) return;
        Highlight = (Highlight + step + Suggestions.Count) % Suggestions.Count;
    }

    public void ChooseHighlighted()
    {
        if (Highlight >= 0 && Highlight < Suggestions.Count) Choose(Suggestions[Highlight]);
        else Commit(preferMatch: true);
    }

    public void Choose(HeroSuggestion suggestion)
    {
        Text = suggestion.Name;
        Close();
        Commit(preferMatch: true);
    }

    public void Cancel()
    {
        Text = Hero ?? "";
        Close();
    }

    // preferMatch: Enter or a click on a suggestion, which re-sends even when the value
    // did not change, so a hero the server rejected can be sent again.
    public void Commit(bool preferMatch = false)
    {
        var typed = Text.Trim();
        if (typed.Length == 0)
        {
            // Nothing to clear: Enter again on an empty box (Easy moves the box to the turn's second,
            // empty slot after the first hero) used to send an empty pick and use up an Undo step.
            if (Hero is null) return;
            Hero = null;
            Text = "";
            _owner.SendHero(this, null);
            return;
        }

        var hero = _owner.ResolveHero(typed);
        if (hero is null)
        {
            Text = Hero ?? "";
            Toasts.Error(Loc.T("Control.HeroNotFound"));
            return;
        }
        if (_owner.IsTaken(hero, SlotId))
        {
            Text = Hero ?? "";
            Toasts.Error(Loc.F("Control.HeroTaken", hero));
            return;
        }

        var changed = hero != Hero;
        Hero = hero;
        Text = hero;
        if (changed || preferMatch) _owner.SendHero(this, hero);
    }

    public void RequestFocus() => FocusRequested?.Invoke();
}

// One player row: nickname, lane, and the two-step swap button.
public sealed class PlayerSlot : ObservableObject
{
    private readonly SideViewModel _side;
    private readonly Debouncer _save = new();
    private string _name = "";
    private string _position = "";
    private bool _isSwapping;

    public PlayerSlot(SideViewModel side, int index)
    {
        _side = side;
        Index = index;
        SwapCommand = new RelayCommand(() => side.SwapPlayer(this));
    }

    public int Index { get; }
    public int Number => Index + 1;
    public string Placeholder => Loc.F("Team.PlayerN", Number);
    public ICommand SwapCommand { get; }
    public static IReadOnlyList<PositionChoice> Positions => PlayerEditor.Positions;

    public string Name
    {
        get => _name;
        set
        {
            if (!Set(ref _name, value ?? "")) return;
            OnPropertyChanged(nameof(DisplayName));
            OnPropertyChanged(nameof(PositionName));
            OnPropertyChanged(nameof(MoveName));
            _save.Run(() =>
            {
                if (_side.Owner.Emit("updatePlayerName", new { team = _side.Key, index = Index, name = Name })) _side.FlashSaved();
            });
        }
    }

    // Sends a waiting name now (a swap, or leaving the box).
    public void SaveNow() => _save.Flush();

    public string Position
    {
        get => _position;
        set
        {
            if (!Set(ref _position, value ?? "")) return;
            _side.Owner.Emit("updatePlayerPosition", new { team = _side.Key, index = Index, position = Position });
        }
    }

    public bool IsSwapping
    {
        get => _isSwapping;
        set
        {
            if (Set(ref _isSwapping, value)) OnPropertyChanged(nameof(SwapLabel));
        }
    }

    public string SwapLabel => Loc.T(IsSwapping ? "Control.Cancel" : "Control.Swap");

    // What a screen reader says for the row's lane box ("Position of Player 1").
    public string PositionName => Loc.F("Control.PositionOf", DisplayName);
    public string DisplayName => _name.Length > 0 ? _name : Placeholder;
    // Easy's Move button, for screen readers: "Move Player 1".
    public string MoveName => Loc.F("Live.MoveName", DisplayName);

    public void Apply(string name, string position, bool editingName, bool editingPosition)
    {
        if (!editingName && name != _name)
        {
            _name = name;
            OnPropertyChanged(nameof(Name));
            OnPropertyChanged(nameof(DisplayName));
            OnPropertyChanged(nameof(PositionName));
            OnPropertyChanged(nameof(MoveName));
        }
        if (!editingPosition && position != _position)
        {
            _position = position;
            OnPropertyChanged(nameof(Position));
        }
    }

    public void SetNameLocally(string name)
    {
        _name = name;
        OnPropertyChanged(nameof(Name));
    }

    public void RefreshText()
    {
        OnPropertyChanged(nameof(Placeholder));
        OnPropertyChanged(nameof(SwapLabel));
        OnPropertyChanged(nameof(PositionName));
        OnPropertyChanged(nameof(DisplayName));
        OnPropertyChanged(nameof(MoveName));
    }
}

// One side of the board: blue or red.
public sealed class SideViewModel : ObservableObject
{
    private readonly Debouncer _nameSave = new();
    private readonly Debouncer _tagSave = new();
    private string _tag = "";
    private string _name = "";
    private string _scoreText = "0";
    private string? _logoUrl;
    private bool _saved;
    private TeamChoice? _loadTeam;

    public SideViewModel(ControlViewModel owner, string key)
    {
        Owner = owner;
        Key = key;
        IsBlue = key == "teamBlue";
        Players = Enumerable.Range(0, ControlState.PickCount).Select(i => new PlayerSlot(this, i)).ToList();
        Picks = Enumerable.Range(0, ControlState.PickCount)
            .Select(i => new HeroSlot(owner, key, "Pick", i)).ToList();
        Bans = Enumerable.Range(0, ControlState.BanCount)
            .Select(i => new HeroSlot(owner, key, "Ban", i)).ToList();
        // One row per player: nickname, lane and that player's pick, so the board reads
        // across the way the operator thinks about it.
        Rows = Players.Select((player, i) => new BoardRow(player, Picks[i])).ToList();

        UploadLogoCommand = new AsyncRelayCommand(UploadLogoAsync);
        ClearLogoCommand = new AsyncRelayCommand(ClearLogoAsync);
        // Busy while the server works, so a quick double press cannot count two games.
        AddPointCommand = new AsyncRelayCommand(() => owner.FinishGameAsync(IsBlue ? "blue" : "red"));
        RemovePointCommand = new AsyncRelayCommand(() => owner.UndoGameAsync(IsBlue ? "blue" : "red"));
    }

    // -1: take back the last game this side won.
    public ICommand RemovePointCommand { get; }
    public string RemovePointName => Loc.F("Flow.RemovePointName", ControlViewModel.SideName(this));

    // Greyed out at 0, from the score the server last sent rather than the text box: a
    // half-typed number must not make the button pressable. The server refuses at 0 as well.
    private int _serverScore;
    public bool CanRemovePoint => _serverScore > 0;

    public ICommand AddPointCommand { get; }

    // What screen readers and UI automation call the +1 button: "+1 PSG Esports".
    public string AddPointName => Loc.F("Flow.AddPointName", ControlViewModel.SideName(this));

    public ControlViewModel Owner { get; }
    public string Key { get; }
    public bool IsBlue { get; }
    public string Title => Loc.T(IsBlue ? "Control.BlueTeam" : "Control.RedTeam");
    public IReadOnlyList<PlayerSlot> Players { get; }
    public IReadOnlyList<HeroSlot> Picks { get; }
    public IReadOnlyList<HeroSlot> Bans { get; }
    public IReadOnlyList<BoardRow> Rows { get; }
    public ICommand UploadLogoCommand { get; }
    public ICommand ClearLogoCommand { get; }

    public string Name
    {
        get => _name;
        set
        {
            if (!Set(ref _name, value ?? "")) return;
            OnPropertyChanged(nameof(AddPointName));
            OnPropertyChanged(nameof(RemovePointName));
            _nameSave.Run(() =>
            {
                if (Owner.Emit("updateTeamName", new { team = Key, name = Name })) FlashSaved();
            });
        }
    }

    // Empty is allowed, unlike the name: it means "no tag", and the overlay then shows no badge.
    public string Tag
    {
        get => _tag;
        set
        {
            if (!Set(ref _tag, value ?? "")) return;
            _tagSave.Run(() =>
            {
                if (Owner.Emit("updateTeamTag", new { team = Key, tag = Tag })) FlashSaved();
            });
        }
    }

    // Sent on Enter or when the box is left (the binding's LostFocus trigger), never per key press: an
    // empty box between two digits used to go out as 0, which cleared a game's winner and then gave it to
    // whichever side gained the point. An empty or unreadable box goes back to the server's score.
    public string ScoreText
    {
        get => _scoreText;
        set
        {
            if (!Set(ref _scoreText, value ?? "")) return;
            if (Scores.Parse(_scoreText) is not { } score)
            {
                _scoreText = _serverScore.ToString();
                OnPropertyChanged(nameof(ScoreText));
                return;
            }
            if (Owner.Emit("updateScore", new { team = Key, score })) FlashSaved();
        }
    }

    public void FlushEdits()
    {
        _nameSave.Flush();
        _tagSave.Flush();
        foreach (var player in Players) player.SaveNow();
    }

    public string? LogoUrl
    {
        get => _logoUrl;
        private set { if (Set(ref _logoUrl, value)) OnPropertyChanged(nameof(HasLogo)); }
    }

    // The badge on Live's cards when there is no logo: the tag, else the first letters of the name.
    public string Initials => Tag.Trim() is { Length: > 0 } tag ? tag
        : string.Concat(ControlViewModel.SideName(this).Split(' ', StringSplitOptions.RemoveEmptyEntries).Take(2).Select(w => char.ToUpperInvariant(w[0])));
    public bool HasLogo => LogoUrl is not null;

    // The registry picker: choosing a team fills this side with its name, logo and roster.
    public TeamChoice? LoadTeam
    {
        get => _loadTeam;
        set
        {
            if (!Set(ref _loadTeam, value) || value is null) return;
            _ = LoadFromRegistryAsync(value);
        }
    }

    public bool Saved
    {
        get => _saved;
        private set
        {
            if (Set(ref _saved, value)) OnPropertyChanged(nameof(SaveText));
        }
    }

    public string SaveText => Loc.T(Saved ? "Control.Saved" : "Control.AutoSaves");

    public void FlashSaved()
    {
        Saved = true;
        var timer = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromSeconds(1.4) };
        timer.Tick += (_, _) =>
        {
            timer.Stop();
            Saved = false;
        };
        timer.Start();
    }

    private async Task LoadFromRegistryAsync(TeamChoice choice)
    {
        try
        {
            await Owner.Services.Api.PostAsync<OkReply>($"/api/teams/{Uri.EscapeDataString(choice.Id)}/live", new { team = Key });
            Toasts.Info(Loc.T("Control.TeamLoaded"));
        }
        catch (Exception error)
        {
            Toasts.Error(error.Message);
        }
        finally
        {
            _loadTeam = null;
            OnPropertyChanged(nameof(LoadTeam));
        }
    }

    private async Task UploadLogoAsync()
    {
        var path = Dialogs.PickImage();
        if (path is null) return;
        if (!TeamMediaSide.TryType(path, out var type))
        {
            Toasts.Error(Loc.T("Team.LogoType"));
            return;
        }
        if (new System.IO.FileInfo(path).Length > TeamMedia.MaxBytes)
        {
            Toasts.Error(Loc.T("Team.LogoTooBig"));
            return;
        }
        var bytes = await System.IO.File.ReadAllBytesAsync(path);
        await Owner.Services.Api.PostBytesAsync<OkReply>($"/api/team-logo/{Key}", bytes, type);
        Toasts.Info(Loc.T("Team.LogoUploaded"));
    }

    private async Task ClearLogoAsync()
    {
        await Owner.Services.Api.DeleteAsync<OkReply>($"/api/team-logo/{Key}");
        Toasts.Info(Loc.T("Team.LogoCleared"));
    }

    public void Apply(SideState side, Func<object, bool> isEditing)
    {
        if (!isEditing(this) && side.Name != _name)
        {
            _name = side.Name;
            OnPropertyChanged(nameof(Name));
            OnPropertyChanged(nameof(AddPointName));
            OnPropertyChanged(nameof(RemovePointName));
        }
        if (!isEditing(this) && side.Tag != _tag)
        {
            _tag = side.Tag;
            OnPropertyChanged(nameof(Tag));
        }
        if (side.Score != _serverScore)
        {
            _serverScore = side.Score;
            OnPropertyChanged(nameof(CanRemovePoint));
        }

        var score = side.Score.ToString();
        if (!isEditing(this) && score != _scoreText)
        {
            _scoreText = score;
            OnPropertyChanged(nameof(ScoreText));
        }

        // The side's logo is its own file (blue-team / red-team), or the registry team's
        // file when this side was filled from the registry.
        LogoUrl = side.LogoVersion > 0 && side.LogoExt.Length > 0
            ? Owner.Services.Url($"/images/team-logos/{side.LogoSource ?? (IsBlue ? "blue-team" : "red-team")}.{side.LogoExt}?v={side.LogoVersion}")
            : null;

        OnPropertyChanged(nameof(Initials));

        for (var i = 0; i < Players.Count; i++)
            Players[i].Apply(side.Players.ElementAtOrDefault(i) ?? "", side.Positions.ElementAtOrDefault(i) ?? "",
                isEditing(Players[i]), isEditing(Players[i]));

        for (var i = 0; i < Picks.Count; i++)
            Picks[i].Apply(side.Picks.ElementAtOrDefault(i), isEditing(Picks[i]), side.PicksPending.ElementAtOrDefault(i));
        for (var i = 0; i < Bans.Count; i++) Bans[i].Apply(side.Bans.ElementAtOrDefault(i), isEditing(Bans[i]));
    }

    private PlayerSlot? _swapFrom;

    // Two taps: the first arms a row, the second swaps the two nicknames.
    public void SwapPlayer(PlayerSlot slot)
    {
        if (_swapFrom is null)
        {
            _swapFrom = slot;
            slot.IsSwapping = true;
            return;
        }
        var from = _swapFrom;
        _swapFrom = null;
        from.IsSwapping = false;
        if (ReferenceEquals(from, slot)) return;
        SwapPlayers(from, slot);
    }

    // Names swap; lanes stay with the row.
    public void SwapPlayers(PlayerSlot from, PlayerSlot to)
    {
        // Sent at once: focus is on a button, so a state push inside the usual delay put the old names back.
        (from.Name, to.Name) = (to.Name, from.Name);
        from.SaveNow();
        to.SaveNow();
        if (Owner.Services.Socket?.IsConnected == true) Toasts.Info(Loc.F("Control.PlayerSwapped", from.Number, to.Number));
    }

    // The server swaps the picks with their confirmed state (domain/match.ts swapPicks); an empty slot works too.
    public void SwapPicks(HeroSlot from, HeroSlot to)
    {
        Owner.Emit("swapPicks", new { team = Key, index1 = from.Index, index2 = to.Index });
        Toasts.Info(Loc.F("Control.PickSwapped", from.Index + 1, to.Index + 1));
    }

    private HeroSlot? _pickSwapFrom;

    public void SwapPick(HeroSlot slot)
    {
        if (_pickSwapFrom is null)
        {
            _pickSwapFrom = slot;
            slot.IsActive = slot.IsActive; // no visual change; the button carries the state
            OnPropertyChanged(nameof(PickSwapFromIndex));
            return;
        }
        var from = _pickSwapFrom;
        _pickSwapFrom = null;
        OnPropertyChanged(nameof(PickSwapFromIndex));
        if (ReferenceEquals(from, slot)) return;
        SwapPicks(from, slot);
    }

    public int PickSwapFromIndex => _pickSwapFrom?.Index ?? -1;

    public void RefreshText()
    {
        OnPropertyChanged(nameof(Title));
        OnPropertyChanged(nameof(SaveText));
        foreach (var player in Players) player.RefreshText();
        foreach (var slot in Picks.Concat(Bans)) slot.RefreshText();
    }
}

internal static class TeamMediaSide
{
    public static bool TryType(string path, out string type)
    {
        type = System.IO.Path.GetExtension(path).ToLowerInvariant() switch
        {
            ".png" => "image/png",
            ".jpg" or ".jpeg" => "image/jpeg",
            ".webp" => "image/webp",
            _ => ""
        };
        return type.Length > 0;
    }
}

public sealed record BoardRow(PlayerSlot Player, HeroSlot Pick);

public sealed class SeqBadge(string label, int index) : ObservableObject
{
    private bool _isCurrent;
    private bool _isDone;

    public string Text { get; } = $"{index + 1}. {label}";
    public bool IsCurrent { get => _isCurrent; set => Set(ref _isCurrent, value); }
    public bool IsDone { get => _isDone; set => Set(ref _isDone, value); }
}

public sealed class SfxRow : ObservableObject
{
    private readonly ControlViewModel _owner;
    private readonly Debouncer _send = new(150);
    private double _value = 100;

    public SfxRow(ControlViewModel owner, string key)
    {
        _owner = owner;
        Key = key;
        TestCommand = new RelayCommand(() => owner.TestSound(Key, Value / 100));
    }

    public string Key { get; }
    public string Label => Loc.T("Sfx." + Key);
    public string Note => Loc.T("Sfx." + Key + ".note");
    public ICommand TestCommand { get; }

    public double Value
    {
        get => _value;
        set
        {
            if (!Set(ref _value, value)) return;
            OnPropertyChanged(nameof(ValueText));
            _send.Run(() => _owner.Emit("updateSfx", new Dictionary<string, double> { [Key] = Math.Round(Value) / 100 }));
        }
    }

    public string ValueText => $"{Math.Round(Value)}%";

    public void Apply(double level)
    {
        var percent = Math.Round(level * 100);
        if (Math.Abs(percent - _value) < 0.5) return;
        _value = percent;
        OnPropertyChanged(nameof(Value));
        OnPropertyChanged(nameof(ValueText));
    }

    public void RefreshText()
    {
        OnPropertyChanged(nameof(Label));
        OnPropertyChanged(nameof(Note));
    }
}

public sealed record HintRow(string Keys, string Label);
