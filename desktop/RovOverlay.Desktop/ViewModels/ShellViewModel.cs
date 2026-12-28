using System.Collections.ObjectModel;
using System.IO;
using System.Text.Json.Nodes;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using RovOverlay.Desktop.Core;
using RovOverlay.Desktop.Models;
using RovOverlay.Desktop.Services;

namespace RovOverlay.Desktop.ViewModels;

public sealed class NavItem : ObservableObject
{
    private readonly ShellViewModel _shell;
    private readonly Func<object> _create;
    private object? _page;
    private bool _isSelected;

    public NavItem(ShellViewModel shell, string key, string iconKey, Func<object> create)
    {
        _shell = shell;
        _create = create;
        Key = key;
        IconKey = iconKey;
        Loc.Instance.Changed += () => OnPropertyChanged(nameof(Title));
    }

    public string Key { get; }
    public string IconKey { get; }
    // A line icon from Theme/Shell.xaml.
    public Geometry? Icon => Application.Current?.TryFindResource(IconKey) as Geometry;
    public string Title => Loc.T("Nav." + Key);

    // Pages are created once and kept, so switching back is instant and keeps what the
    // operator was in the middle of.
    public object Page => _page ??= _create();

    public bool IsSelected
    {
        get => _isSelected;
        set
        {
            if (Set(ref _isSelected, value) && value) _shell.Navigate(this);
        }
    }

    internal void Deselect()
    {
        _isSelected = false;
        OnPropertyChanged(nameof(IsSelected));
    }
}

public sealed class ShellViewModel : ObservableObject
{
    private readonly AppServices _services;
    private readonly string _startPage;
    private object? _currentPage;
    private bool _isStarting;
    private string? _startupError;
    private bool _isConnected;
    private bool _hasState;
    private string _blueName = "BLUE";
    private string _redName = "RED";
    private int _blueScore;
    private int _redScore;
    private bool _bannerOnAir;
    private bool _draftRunning;
    private string _overlaySize = "1080";
    private LiveInfo? _live;
    private bool _isObsOpen;

    public ShellViewModel(AppServices services, string? startPage)
    {
        _services = services;
        _startPage = startPage ?? "Home";

        // The rail follows the work: set up an event, add teams, style the graphics, go live, read the stats
        // (docs/PLAN.md §3). The 3.x screens are hosted as they are: the tournament list is Event, the Control
        // Panel is Live, Analytics is Stats, the Guide is Help, and Hotkeys is a tab of Settings.
        NavItems =
        [
            new NavItem(this, "Home", "IconHome", () => new HomeDashboardViewModel(services, this)),
            new NavItem(this, "Event", "IconEvent", () => new HomeViewModel(services, this)),
            new NavItem(this, "Teams", "IconTeams", () => new TeamsViewModel(services, this)),
            new NavItem(this, "Overlay", "IconOverlay", () => new OverlayViewModel(services, this)),
            new NavItem(this, "Live", "IconLive", () => new ControlViewModel(services, this)),
            new NavItem(this, "Stats", "IconStats", () => new AnalyticsViewModel(services))
        ];
        // Support sits just above Settings, apart from the working screens (docs/PLAN.md \u00A710).
        BottomItems =
        [
            new NavItem(this, "Help", "IconHelp", () => new GuideViewModel(services)),
            new NavItem(this, "Support", "IconSupport", () => new SupportViewModel(services)),
            new NavItem(this, "Settings", "IconSettings", () => new SettingsHostViewModel(services, this))
        ];
        ObsSources = ObsSourceRow.Create(services);
        OnAirPanel = new OnAirPanelViewModel(services, this);
        Search = new SearchViewModel(services, this);
        ToggleOnAirCommand = new RelayCommand(() => IsOnAirOpen = !IsOnAirOpen);
        UiMode.Changed += () =>
        {
            foreach (var name in new[] { nameof(IsPro), nameof(IsEasy), nameof(TextSize), nameof(IsText100), nameof(IsText125), nameof(IsText150) })
                OnPropertyChanged(name);
        };

        RetryCommand = new AsyncRelayCommand(StartAsync);
        ToggleLanguageCommand = new RelayCommand(() => Loc.Instance.Language = Loc.Instance.Language == "th" ? "en" : "th");
        ToggleObsCommand = new RelayCommand(() => IsObsOpen = !IsObsOpen);
        ToggleNoticesCommand = new RelayCommand(() => Notices.IsOpen = !Notices.IsOpen);
        ShowUpdateCommand = new RelayCommand(() => ShowUpdate(force: true));
        DismissAllNoticesCommand = new RelayCommand(() => Notices.DismissAll());
        BackCommand = new RelayCommand(Back, () => CanGoBack);
        // A click on the sidebar item already selected still has to leave a page opened
        // on top of it (a tournament opened from Home), so this is a command, not just
        // the radio button's checked state.
        NavigateCommand = new RelayCommand(p =>
        {
            if (p is not NavItem item) return;
            if (item.IsSelected) Navigate(item);
            else item.IsSelected = true;
        });

        // A finished download asks to go in, but never mid-broadcast (OnAir): it waits with
        // only the title-bar pill lit, and asks once the overlay is down and no draft runs.
        services.Updates.Ready += () =>
        {
            _updatePending = true;
            TryShowUpdate();
        };
        PropertyChanged += (_, e) =>
        {
            if (e.PropertyName == nameof(BannerOnAir)) TryShowUpdate();
        };
        _whatsNew = WhatsNewNotes(services.Settings);

        services.StateUpdated += ApplyState;
        services.ConnectionChanged += connected =>
        {
            IsConnected = connected;
            if (connected) _ = RefreshLiveAsync();
        };
        services.DataChanged += change =>
        {
            if (change.Topic == "live") _ = RefreshLiveAsync();
        };
        services.Backend.Exited += () => Application.Current?.Dispatcher.InvokeAsync(() =>
        {
            IsConnected = false;
            StartupError = Loc.T("Error.Exited");
        });

        Loc.Instance.Changed += () =>
        {
            OnPropertyChanged(nameof(ConnectionText));
            OnPropertyChanged(nameof(BannerText));
            OnPropertyChanged(nameof(BannerTip));
            OnPropertyChanged(nameof(LiveMatchText));
            OnPropertyChanged(nameof(LanguageCode));
        };
    }

    public IReadOnlyList<NavItem> NavItems { get; }
    public IReadOnlyList<NavItem> BottomItems { get; }
    public OnAirPanelViewModel OnAirPanel { get; }
    public SearchViewModel Search { get; }
    public ICommand ToggleOnAirCommand { get; }

    // The one app-wide Easy/Pro setting (the switch at the foot of the rail, and Settings). Saved as the operator's
    // choice; --mode on the command line only sets it for that run.
    public bool IsPro
    {
        get => UiMode.IsPro;
        set => SetMode(value ? UiMode.Pro : UiMode.Easy);
    }

    public bool IsEasy
    {
        get => !UiMode.IsPro;
        set => SetMode(value ? UiMode.Easy : UiMode.Pro);
    }

    // Settings' text size: 100, 125 or 150 %. Saved at once, like the mode.
    public int TextSize
    {
        get => UiMode.TextSize;
        set
        {
            if (UiMode.NormaliseTextSize(value) == UiMode.TextSize) return;
            UiMode.Apply(UiMode.Current, value);
            _services.Settings.TextSize = UiMode.TextSize;
            _services.Settings.Save();
        }
    }
    public bool IsText100 { get => TextSize == 100; set { if (value) TextSize = 100; } }
    public bool IsText125 { get => TextSize == 125; set { if (value) TextSize = 125; } }
    public bool IsText150 { get => TextSize == 150; set { if (value) TextSize = 150; } }

    public void SetMode(string mode)
    {
        if (UiMode.Normalise(mode) == UiMode.Current) return;
        UiMode.Apply(mode);
        _services.Settings.Mode = UiMode.Current;
        _services.Settings.Save();
    }

    // Live hosts the Control Panel, which needs the width: the On air panel folds to a strip there and opens on a
    // click (docs/PLAN.md §3). Every other screen shows it whole.
    private bool _isOnAirOpen;
    // The editor inside the app (P3) folds it the same way, so the picture gets the room.
    public bool IsOnLive => CurrentPage is ControlViewModel or OverlayEditorViewModel;
    public bool IsOnAirOpen
    {
        get => _isOnAirOpen;
        set
        {
            if (!Set(ref _isOnAirOpen, value)) return;
            OnPropertyChanged(nameof(ShowOnAirPanel));
            OnPropertyChanged(nameof(ShowOnAirStrip));
            OnPropertyChanged(nameof(OnAirFloats));
        }
    }
    // Live's On air tab has its own right panel, "What viewers see" (P5), so neither the panel nor the strip shows there.
    public bool IsLiveOnAir => CurrentPage is ControlViewModel { IsOnAirTab: true };
    public bool ShowOnAirPanel => !IsLiveOnAir && (!IsOnLive || IsOnAirOpen);
    // On Live the strip stays and the opened panel lies over the page instead of narrowing it (the user, 2026-12-28): pushed
    // aside, Easy's Control panel squeezed its player rows to nothing under about 1600 px.
    public bool ShowOnAirStrip => !IsLiveOnAir && IsOnLive;
    public bool OnAirFloats => ShowOnAirPanel && IsOnLive;

    internal void OnLiveTabChanged()
    {
        _isOnAirOpen = false;
        OnPropertyChanged(nameof(IsOnAirOpen));
        OnPropertyChanged(nameof(ShowOnAirPanel));
        OnPropertyChanged(nameof(ShowOnAirStrip));
        OnPropertyChanged(nameof(OnAirFloats));
    }
    public IReadOnlyList<ObsSourceRow> ObsSources { get; }
    public ObservableCollection<Toast> ToastItems => Toasts.Items;

    // The bell and the "ready" pill in the title bar. Both are visible from every screen
    // because a message about the app matters wherever the operator happens to be.
    public NoticeService Notices => _services.Notices;
    public UpdateService Updates => _services.Updates;

    private bool _updatePending;

    // The release notes of the version just updated to, shown once (null: nothing to show).
    private string? _whatsNew;

    // "Do not interrupt": the overlay is visible to viewers, or a draft is under way (it stays
    // under way until the board is reset, so a game being played after the draft counts too).
    // No state yet counts as on air: the app has just started and does not know.
    private bool OnAir => !HasState || BannerOnAir || _draftRunning;

    // A match is on air right now (the banner is up or a draft is under way): "Test on stream" asks first.
    public bool IsBroadcasting => BannerOnAir || _draftRunning;

    private bool _asking;

    // Called on every state update; _asking stops a second dialog opening over the first while it waits.
    private void TryShowUpdate()
    {
        if (OnAir || _asking) return;
        _asking = true;
        try
        {
            if (_whatsNew is { } notes)
            {
                _whatsNew = null;
                Dialogs.ShowWhatsNew(AppVersion.Text, notes);
                _services.Settings.LastRunVersion = AppVersion.Text;
                _services.Settings.Save();
            }
            if (_updatePending && !OnAir) ShowUpdate(force: false);
        }
        finally { _asking = false; }
    }

    // The bundle carries this version's docs/release-notes file (scripts/pack.ps1). Only an update shows it:
    // a first install (no version recorded) and a build from the repo (no file) record the version quietly.
    private static string? WhatsNewNotes(AppSettings settings)
    {
        if (settings.LastRunVersion == AppVersion.Text) return null;
        var file = Path.Combine(AppContext.BaseDirectory, "release-notes.md");
        string? notes = null;
        try
        {
            if (settings.LastRunVersion is not null && File.Exists(file)) notes = File.ReadAllText(file);
        }
        catch (IOException) { }
        if (string.IsNullOrWhiteSpace(notes))
        {
            settings.LastRunVersion = AppVersion.Text;
            settings.Save();
            return null;
        }
        return notes;
    }

    // force: the operator clicked the version pill, so they are asking for it. Otherwise
    // this is the app deciding to interrupt, which it only does while nothing is on air.
    private void ShowUpdate(bool force)
    {
        if (!Updates.IsReady) return;
        if (!force && OnAir) return;

        _updatePending = false;
        if (Dialogs.AskUpdate(Updates.ReadyVersion ?? "", Updates.ReleaseNotes)) Updates.ApplyNow();
    }

    public ICommand RetryCommand { get; }
    public ICommand ToggleLanguageCommand { get; }
    public ICommand ToggleObsCommand { get; }
    public ICommand ToggleNoticesCommand { get; }
    public ICommand ShowUpdateCommand { get; }
    public ICommand DismissAllNoticesCommand { get; }
    public ICommand BackCommand { get; }
    public ICommand NavigateCommand { get; }

    // Pages opened on top of a sidebar screen, newest last. Esc and the mouse's back
    // button walk back through them, as Esc did in v2.
    private readonly Stack<object> _back = new();

    public bool CanGoBack => _back.Count > 0;

    public void Open(object page)
    {
        if (CurrentPage is not null) _back.Push(CurrentPage);
        CurrentPage = page;
        OnPropertyChanged(nameof(CanGoBack));
    }

    public void Back()
    {
        if (_back.Count == 0) return;
        (CurrentPage as IClosablePage)?.OnClosed();
        CurrentPage = _back.Pop();
        OnPropertyChanged(nameof(CanGoBack));
    }

    private void CloseStack()
    {
        (CurrentPage as IClosablePage)?.OnClosed();
        while (_back.Count > 0) (_back.Pop() as IClosablePage)?.OnClosed();
        OnPropertyChanged(nameof(CanGoBack));
    }

    public object? CurrentPage
    {
        get => _currentPage;
        private set
        {
            if (!Set(ref _currentPage, value)) return;
            _isOnAirOpen = false;
            OnPropertyChanged(nameof(IsOnAirOpen));
            OnPropertyChanged(nameof(IsOnLive));
            OnPropertyChanged(nameof(ShowOnAirPanel));
            OnPropertyChanged(nameof(ShowOnAirStrip));
            OnPropertyChanged(nameof(OnAirFloats));
        }
    }

    public bool IsStarting
    {
        get => _isStarting;
        private set
        {
            if (!Set(ref _isStarting, value)) return;
            OnPropertyChanged(nameof(ShowOverlay));
            OnPropertyChanged(nameof(ConnectionText));
        }
    }

    public string? StartupError
    {
        get => _startupError;
        private set
        {
            if (!Set(ref _startupError, value)) return;
            OnPropertyChanged(nameof(ShowOverlay));
            OnPropertyChanged(nameof(HasError));
        }
    }

    public bool HasError => StartupError is not null;
    public bool ShowOverlay => IsStarting || StartupError is not null;

    public bool IsConnected
    {
        get => _isConnected;
        private set
        {
            if (Set(ref _isConnected, value)) OnPropertyChanged(nameof(ConnectionText));
        }
    }

    public string ConnectionText =>
        IsStarting ? Loc.T("Conn.Starting")
        : IsConnected ? Loc.T("Conn.Live")
        : _services.Socket is null ? Loc.T("Conn.Offline")
        : Loc.T("Conn.Connecting");

    public bool HasState { get => _hasState; private set => Set(ref _hasState, value); }
    public string BlueName { get => _blueName; private set => Set(ref _blueName, value); }
    public string RedName { get => _redName; private set => Set(ref _redName, value); }
    public int BlueScore { get => _blueScore; private set => Set(ref _blueScore, value); }
    public int RedScore { get => _redScore; private set => Set(ref _redScore, value); }

    public bool BannerOnAir
    {
        get => _bannerOnAir;
        private set
        {
            if (!Set(ref _bannerOnAir, value)) return;
            OnPropertyChanged(nameof(BannerText));
            OnPropertyChanged(nameof(BannerTip));
        }
    }

    public string BannerText => Loc.T(BannerOnAir ? "Banner.On" : "Banner.Off");
    public string BannerTip => Loc.T(BannerOnAir ? "Banner.OnTip" : "Banner.OffTip");

    public string OverlaySizeText => $"{_overlaySize}p";

    public string LiveMatchText
    {
        get
        {
            if (_live?.MatchId is null) return Loc.T("Live.Quick");
            var tournament = _live.TournamentName ?? "";
            var match = _live.MatchLabel ?? "";
            return _live.GameNo is int game
                ? Loc.F("Live.Match", tournament, match, game)
                : Loc.F("Live.MatchNoGame", tournament, match);
        }
    }

    public bool IsObsOpen { get => _isObsOpen; set => Set(ref _isObsOpen, value); }
    public string LanguageCode => Loc.Instance.Language == "th" ? "TH" : "EN";
    public string ServerUrl => _services.Backend.BaseUri.ToString().TrimEnd('/');
    public string VersionText => "v" + AppVersion.Text;

    public async Task StartAsync()
    {
        StartupError = null;
        IsStarting = true;
        try
        {
            await _services.Backend.StartAsync();
        }
        catch (Exception error)
        {
            StartupError = error.Message;
            return;
        }
        finally
        {
            IsStarting = false;
        }

        _services.Connect();
        OnPropertyChanged(nameof(ConnectionText));
        if (CurrentPage is null)
        {
            NavigateTo(_startPage);
            OpenFromArgument(OpenOnStart);
        }
    }

    // "tournament:<id>", "team:<id>" or "sound", from --open on the command line.
    public string? OpenOnStart { get; init; }

    // "bracket" or "drafts", opened on top of that tournament (--then).
    public string? ThenOnStart { get; init; }

    private void OpenFromArgument(string? target)
    {
        // --open control: Live's Control panel tab (P5), for snapshots
        if (target == "control")
        {
            if (CurrentPage is ControlViewModel live) live.Tab = "control";
            return;
        }
        // --open sound: the Sound screen (S1), for snapshots
        if (target == "sound")
        {
            Open(new SoundViewModel(_services, this));
            return;
        }
        var colon = target?.IndexOf(':') ?? -1;
        if (target is null || colon <= 0) return;
        var id = target[(colon + 1)..];
        switch (target[..colon])
        {
            case "tournament":
                Open(new TournamentViewModel(_services, this, id));
                if (ThenOnStart == "bracket") Open(new BracketViewModel(_services, this, id));
                else if (ThenOnStart == "drafts") Open(new DraftHistoryViewModel(_services, this, id));
                break;
            case "team":
                var team = new TeamProfileViewModel(_services, this, id);
                Open(team);
                if (ThenOnStart == "stats") team.Tab = "stats";
                break;
        }
    }

    public void NavigateTo(string key)
    {
        // The 3.x names still work (--page, and the screens that send the operator on), so nothing that used
        // to open a screen lands on Home by mistake.
        var target = key.ToLowerInvariant() switch
        {
            "control" => "Live",
            "analytics" => "Stats",
            "guide" => "Help",
            "hotkeys" => "Settings",
            "design" => "Overlay",
            "tournaments" => "Event",
            _ => key
        };
        var item = AllItems().FirstOrDefault(i => i.Key.Equals(target, StringComparison.OrdinalIgnoreCase)) ?? NavItems[0];
        if (item.IsSelected) Navigate(item);
        else item.IsSelected = true;
        if (key.Equals("hotkeys", StringComparison.OrdinalIgnoreCase) && item.Page is SettingsHostViewModel settings)
            settings.Tab = "hotkeys";
    }

    internal void Navigate(NavItem target)
    {
        foreach (var item in AllItems())
        {
            if (!ReferenceEquals(item, target) && item.IsSelected) item.Deselect();
        }
        CloseStack();
        CurrentPage = target.Page;
    }

    private IEnumerable<NavItem> AllItems() => NavItems.Concat(BottomItems);

    private void ApplyState(JsonNode state)
    {
        HasState = true;
        BlueName = J.Str(state["teamBlue"]?["name"]) is { Length: > 0 } blue ? blue : "BLUE";
        RedName = J.Str(state["teamRed"]?["name"]) is { Length: > 0 } red ? red : "RED";
        BlueScore = J.Int(state["teamBlue"]?["score"]);
        RedScore = J.Int(state["teamRed"]?["score"]);
        _draftRunning = J.Str(state["draftLabel"]) is { Length: > 0 } label && label != "coming soon";
        BannerOnAir = J.Bool(state["overlayVisible"]) != false;
        TryShowUpdate();

        // The one graphic whose OBS address carries ?sfx=1 (Sound screen, S1).
        var soundGraphic = J.Str(state["sfx"]?["graphic"]) is { Length: > 0 } g ? g : "overlay";
        foreach (var row in ObsSources) row.SetSoundGraphic(soundGraphic);

        var size = J.Str(state["overlaySize"]) is { Length: > 0 } s ? s : "1080";
        if (size != _overlaySize)
        {
            _overlaySize = size;
            OnPropertyChanged(nameof(OverlaySizeText));
        }
    }

    private async Task RefreshLiveAsync()
    {
        try
        {
            _live = (await _services.Api.GetAsync<LiveResponse>("/api/live-match")).Live;
            OnPropertyChanged(nameof(LiveMatchText));
        }
        catch
        {
            // The title strip keeps its last value; the connection light already says why.
        }
    }
}
