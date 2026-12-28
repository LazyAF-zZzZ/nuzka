using System.Collections.ObjectModel;
using System.Windows.Controls;
using System.Windows.Input;
using RovOverlay.Desktop.Core;
using RovOverlay.Desktop.Models;
using RovOverlay.Desktop.Services;

namespace RovOverlay.Desktop.ViewModels;

// One graphic the operator can show or hide in OBS from Live: on only when that graphic is in the screen on air.
// Without OBS the switch is greyed out and the panel says how to do it by hand (the manual fallback).
public sealed class GraphicSwitch(ObsService obs, string key, string route) : ObservableObject
{
    public string Key { get; } = key;
    public string Route { get; } = route;
    public string Label => Loc.T("Live.Graphic." + Key);
    // Lit buttons say so in words too ("● Starting soon"), never by colour alone.
    public string OnLabel => "● " + Label;
    public string StateText => Loc.T(IsOn ? "Live.Showing" : "Live.Hidden");
    public ICommand ToggleCommand => _toggle ??= new RelayCommand(() => IsOn = !IsOn);
    private ICommand? _toggle;
    public bool IsAvailable => obs.IsConnected && obs.ProgramItems.ContainsKey(Route);
    public string Tip => !obs.IsConnected ? Loc.T("Live.NeedObs") : IsAvailable ? Loc.T("Live.SwitchTip") : Loc.T("Live.NotInScreen");

    public bool IsOn
    {
        get => obs.ProgramItems.TryGetValue(Route, out var item) && item.Enabled;
        set
        {
            if (value == IsOn || !IsAvailable) return;
            _ = obs.ShowGraphicAsync(Route, value);
        }
    }

    public void Refresh()
    {
        OnPropertyChanged(nameof(IsOn));
        OnPropertyChanged(nameof(OnLabel));
        OnPropertyChanged(nameof(StateText));
        OnPropertyChanged(nameof(IsAvailable));
        OnPropertyChanged(nameof(Tip));
        OnPropertyChanged(nameof(Label));
    }
}

// One OBS screen (scene) in Pro's Scenes card; the one on air is marked.
public sealed record ObsSceneButton(string Name, bool IsOnAir, ICommand Command);

// The countdown cut's drop-down: "Don't switch" or an OBS screen.
public sealed record SceneOption(string Label, string Value)
{
    public override string ToString() => Label;
}

// Live (P5): two tabs, On air and Control panel. On air shows what viewers see, the two sides, the draft clock, break
// screens and OBS; Control panel is Easy's chips-and-one-hero-box board or Pro's full form (ControlView's own content).
public sealed partial class ControlViewModel
{
    private string _tab = "onair";
    private object? _armed;
    private HeroSlot? _activeSlot;
    private bool _syncingScene;

    private void InitLive()
    {
        ShowOnAirTabCommand = new RelayCommand(() => Tab = "onair");
        ShowControlTabCommand = new RelayCommand(() => Tab = "control");
        StartOrPauseCommand = new RelayCommand(() => { if (DraftIdle) Emit("draftStart"); else TogglePause(); });
        TapMoveCommand = new RelayCommand(p => { if (p is PlayerSlot player) TapMove(player); });
        TapHeroCommand = new RelayCommand(p => { if (p is HeroSlot slot) TapHero(slot); });
        CancelSwapCommand = new RelayCommand(Disarm);
        ToggleBannerCommand = new RelayCommand(ToggleBanner);
        ConnectObsCommand = new AsyncRelayCommand(ConnectObsAsync);
        DisconnectObsCommand = new AsyncRelayCommand(() => Services.Obs.DisconnectAsync());
        AddAllToObsCommand = new AsyncRelayCommand(AddAllToObsAsync);
        ReplaceOldCommand = new AsyncRelayCommand(ReplaceOldAsync);
        CopyLinksCommand = new RelayCommand(() => _shell.IsObsOpen = true);

        BreakScreens =
        [
            new(Services.Obs, "starting", "/overlay-scene?scene=starting"),
            new(Services.Obs, "brb", "/overlay-scene?scene=brb"),
            new(Services.Obs, "ending", "/overlay-scene?scene=ending"),
            new(Services.Obs, "teamcard", "/overlay-team-card?side=blue")
        ];
        ViewerSwitches =
        [
            new(Services.Obs, "scoreboard", "/overlay-scoreboard"),
            new(Services.Obs, "namebar", "/overlay-lower-third"),
            new(Services.Obs, "vs", "/overlay-vs"),
            new(Services.Obs, "standings", "/overlay-standings"),
            new(Services.Obs, "result", "/result")
        ];
        ObsPortText = Services.Obs.Port.ToString();
        Services.Obs.Changed += OnObsChanged;
        UiMode.Changed += () =>
        {
            foreach (var name in new[] { nameof(IsEasy), nameof(IsPro), nameof(ShowEasyControl), nameof(ShowProControl) }) OnPropertyChanged(name);
        };
        OnObsChanged();
    }

    public ShellViewModel Shell => _shell;

    // ---- tabs -------------------------------------------------------------------------------------------------------

    public ICommand ShowOnAirTabCommand { get; private set; } = null!;
    public ICommand ShowControlTabCommand { get; private set; } = null!;

    // "onair" or "control". Kept while the app runs, so coming back to Live lands on the tab left.
    public string Tab
    {
        get => _tab;
        set
        {
            if (!Set(ref _tab, value == "control" ? "control" : "onair")) return;
            Disarm();
            foreach (var name in new[] { nameof(IsOnAirTab), nameof(IsControlTab), nameof(ShowEasyControl), nameof(ShowProControl) })
                OnPropertyChanged(name);
            _shell.OnLiveTabChanged();
        }
    }

    public bool IsOnAirTab { get => Tab == "onair"; set { if (value) Tab = "onair"; } }
    public bool IsControlTab { get => Tab == "control"; set { if (value) Tab = "control"; } }
    public bool IsEasy => !UiMode.IsPro;
    public bool IsPro => UiMode.IsPro;
    public bool ShowEasyControl => IsControlTab && IsEasy;
    public bool ShowProControl => IsControlTab && IsPro;

    // ---- the draft at a glance --------------------------------------------------------------------------------------

    public ICommand StartOrPauseCommand { get; private set; } = null!;
    public ICommand ToggleBannerCommand { get; private set; } = null!;

    public bool DraftIdle => _state is null || _state.DraftPhaseIndex < 0;
    public bool DraftDone => _state is { } s && s.DraftPhaseIndex >= Sequence.Count && Sequence.Count > 0;
    public string StartPauseText => DraftIdle ? Loc.T("Live.StartDraft") : PauseResumeText;
    public string DraftLine => DraftIdle ? Loc.T("Live.DraftReady") : DraftDone ? Loc.T("Control.Done") : _state!.DraftLabel;
    public double DraftProgress => Sequence.Count == 0 ? 0 : Math.Clamp((_state?.DraftPhaseIndex ?? -1) + 1, 0, Sequence.Count) / (double)Sequence.Count;
    public string OnAirTitle => MatchTitle.Length > 0 ? MatchTitle : Loc.F("Live.Versus", SideName(Blue), SideName(Red));
    public string OnAirButtonText => Loc.T(BannerOn ? "Live.TakeOffAir" : "Live.PutOnAir");

    // Easy's "Show overlay" switch: the draft banner viewers see (the same setOverlayVisible as Pro's buttons).
    public bool BannerVisible
    {
        get => BannerOn;
        set { if (value != BannerOn) Emit("setOverlayVisible", new { visible = value }); }
    }

    public string BlueKeyHint => Binding("bluePlus")?.Label() ?? "";
    public string RedKeyHint => Binding("redPlus")?.Label() ?? "";
    public string GameText => Loc.F("Live.Game", _state?.Round ?? 1);

    // The one hero box (Easy): the slot the draft waits on, an empty one first, so in "Pick 1+2" the box moves on to the
    // second pick while the first waits for Confirm. Null before and after the draft.
    public HeroSlot? ActiveSlot
    {
        get => _activeSlot;
        private set
        {
            if (!Set(ref _activeSlot, value)) return;
            OnPropertyChanged(nameof(HasActiveSlot));
        }
    }

    public bool HasActiveSlot => ActiveSlot is not null;

    // Easy's Confirm shows while any pick of this turn waits, even when the box has moved on to an empty one.
    public bool HasPendingTurn => AllSlots().Any(s => s.IsActive && s.IsPending);

    private ICommand? _confirmTurn;
    public ICommand ConfirmTurnCommand => _confirmTurn ??= new RelayCommand(ConfirmTurn);

    // Locks in every waiting pick of this turn at once; the draft moves on when the last one is in (draft-engine).
    private void ConfirmTurn()
    {
        foreach (var s in AllSlots().Where(s => s.IsActive && s.IsPending).ToList())
            Emit("confirmPick", new { team = s.Team, index = s.Index });
    }

    private void ApplyLive(ControlState state)
    {
        var active = AllSlots().Where(s => state.ActiveSlots.Contains(s.SlotId)).ToList();
        ActiveSlot = active.FirstOrDefault(s => s.Hero is null) ?? active.FirstOrDefault(s => s.IsPending) ?? active.FirstOrDefault();
        foreach (var name in new[]
                 {
                     nameof(HasPendingTurn),
                     nameof(DraftIdle), nameof(DraftDone), nameof(StartPauseText), nameof(DraftLine), nameof(DraftProgress),
                     nameof(OnAirTitle), nameof(OnAirButtonText), nameof(BannerVisible), nameof(BlueKeyHint), nameof(RedKeyHint), nameof(GameText)
                 })
            OnPropertyChanged(name);
    }

    private void RefreshLiveText()
    {
        foreach (var name in new[] { nameof(StartPauseText), nameof(DraftLine), nameof(OnAirTitle), nameof(OnAirButtonText), nameof(GameText),
                     nameof(SwapHint), nameof(ObsStatusText), nameof(OldSourcesText) })
            OnPropertyChanged(name);
        foreach (var s in BreakScreens.Concat(ViewerSwitches)) s.Refresh();
        RebuildCountdownScenes();
    }

    // ---- tap to swap (Easy) -----------------------------------------------------------------------------------------

    public ICommand TapMoveCommand { get; private set; } = null!;
    public ICommand TapHeroCommand { get; private set; } = null!;
    public ICommand CancelSwapCommand { get; private set; } = null!;

    // What to tap next, with Cancel beside it; null when nothing is waiting for a second tap.
    public string? SwapHint => _armed switch
    {
        PlayerSlot p => Loc.F("Live.SwapPlayerHint", p.DisplayName),
        HeroSlot h => Loc.F("Live.SwapHeroHint", h.Hero ?? Loc.T("Live.EmptySlot")),
        _ => null
    };

    public bool HasSwapHint => _armed is not null;

    // Tap Move on one player, then on another of the same side: their names swap (lanes stay with the row). Tapping the
    // same row again cancels; a player of the other side starts again from that one.
    public void TapMove(PlayerSlot player)
    {
        if (_armed is PlayerSlot first && SideOf(first) == SideOf(player))
        {
            Disarm();
            if (!ReferenceEquals(first, player)) SideOf(player).SwapPlayers(first, player);
            return;
        }
        Arm(player);
    }

    // Tap one hero, then another of the same side: the picks swap, each keeping its confirmed state; an empty slot works.
    public void TapHero(HeroSlot slot)
    {
        if (slot.IsBan) return;
        if (_armed is HeroSlot first && first.Team == slot.Team)
        {
            Disarm();
            if (!ReferenceEquals(first, slot)) (slot.Team == "teamBlue" ? Blue : Red).SwapPicks(first, slot);
            return;
        }
        Arm(slot);
    }

    private SideViewModel SideOf(PlayerSlot player) => Blue.Players.Contains(player) ? Blue : Red;

    private void Arm(object item)
    {
        Disarm();
        _armed = item;
        if (item is PlayerSlot p) p.IsSwapping = true;
        if (item is HeroSlot h) h.IsArmed = true;
        OnPropertyChanged(nameof(SwapHint));
        OnPropertyChanged(nameof(HasSwapHint));
    }

    private void Disarm()
    {
        if (_armed is PlayerSlot p) p.IsSwapping = false;
        if (_armed is HeroSlot h) h.IsArmed = false;
        _armed = null;
        OnPropertyChanged(nameof(SwapHint));
        OnPropertyChanged(nameof(HasSwapHint));
    }

    // ---- OBS --------------------------------------------------------------------------------------------------------

    public ObsService Obs => Services.Obs;
    public IReadOnlyList<GraphicSwitch> BreakScreens { get; private set; } = [];
    public IReadOnlyList<GraphicSwitch> ViewerSwitches { get; private set; } = [];
    public ObservableCollection<ObsSceneButton> ObsScenes { get; } = new();
    public ObservableCollection<SceneOption> CountdownScenes { get; } = new();

    public ICommand ConnectObsCommand { get; private set; } = null!;
    public ICommand DisconnectObsCommand { get; private set; } = null!;
    public ICommand AddAllToObsCommand { get; private set; } = null!;
    public ICommand ReplaceOldCommand { get; private set; } = null!;
    public ICommand CopyLinksCommand { get; private set; } = null!;

    public bool ObsConnected => Obs.IsConnected;
    public string ObsStatusText => Obs.IsConnected
        ? Loc.F("Live.ObsConnected", Obs.ProgramScene ?? "—")
        : Loc.T("Live.ObsNotConnected");
    public string ObsPortText { get; set; } = "4455";
    public bool HasSavedObsPassword => Obs.HasSavedPassword;
    public bool HasOldSources => Obs.IsConnected && Obs.OldSources.Count > 0;
    public string OldSourcesText => Loc.F("Live.OldSources", Obs.OldSources.Count);

    private SceneOption? _countdownScene;
    public SceneOption? CountdownScene
    {
        get => _countdownScene;
        set
        {
            if (!Set(ref _countdownScene, value) || _syncingScene || value is null) return;
            Obs.SetCountdownScene(value.Value);
        }
    }

    // The password comes from the PasswordBox (never bound, never kept here); empty means "use the saved one".
    private async Task ConnectObsAsync(object? parameter)
    {
        var box = parameter as PasswordBox;
        if (!int.TryParse(ObsPortText.Trim(), out var port) || port is < 1 or > 65535)
        {
            Toasts.Error(Loc.T("Live.ObsBadPort"));
            return;
        }
        var typed = box?.Password;
        if (await Obs.ConnectAsync(Obs.Host, port, string.IsNullOrEmpty(typed) ? null : typed)) box?.Clear();
    }

    // Every Nuzka graphic, sized; only the draft graphic the overlay size uses starts visible. The draft graphic not in
    // use (1080p or 1440p) is left out, so OBS gets one draft graphic, not two playing the same sounds.
    private async Task AddAllToObsAsync()
    {
        var draft = Is1440 ? "/overlay-1440" : "/overlay";
        var other = Is1440 ? "/overlay" : "/overlay-1440";
        var rows = _shell.ObsSources.Where(r => r.Route != other).ToList();
        var soundUrl = rows.FirstOrDefault(r => r.HasSfx)?.Url ?? "";
        var graphics = rows.Select(r => new ObsGraphic(ObsActions.NamePrefix + r.Name, r.Url,
            r.Route == "/overlay-1440" ? 2560 : 1920, r.Route == "/overlay-1440" ? 1440 : 1080, r.Route == draft)).ToList();
        if (await Obs.RunAsync(obs => ObsActions.AddAllAsync(obs, graphics, soundUrl)) is var (added, updated) && added + updated > 0)
            Toasts.Info(Loc.F("Live.AddedAll", added, updated, ObsActions.SceneName));
    }

    private async Task ReplaceOldAsync()
    {
        var port = Services.Backend.BaseUri.Port;
        var count = await Obs.RunAsync(obs => ObsActions.ReplacePortAsync(obs, Obs.OldSources, 3000, port));
        if (count > 0) Toasts.Info(Loc.F("Live.Replaced", count, port));
    }

    private void OnObsChanged()
    {
        foreach (var s in BreakScreens.Concat(ViewerSwitches)) s.Refresh();
        ObsScenes.Clear();
        foreach (var scene in Obs.Scenes)
        {
            var name = scene;
            ObsScenes.Add(new ObsSceneButton(name, name == Obs.ProgramScene, new AsyncRelayCommand(() => Obs.SwitchSceneAsync(name))));
        }
        RebuildCountdownScenes();
        foreach (var name in new[] { nameof(ObsConnected), nameof(ObsStatusText), nameof(HasOldSources), nameof(OldSourcesText), nameof(HasSavedObsPassword) })
            OnPropertyChanged(name);
    }

    private void RebuildCountdownScenes()
    {
        _syncingScene = true;
        CountdownScenes.Clear();
        CountdownScenes.Add(new SceneOption(Loc.T("Live.NoCut"), ""));
        var saved = Services.Settings.ObsCountdownScene;
        foreach (var scene in Obs.Scenes) CountdownScenes.Add(new SceneOption(scene, scene));
        // A saved screen OBS no longer lists stays visible, so the choice is never lost silently.
        if (saved is { Length: > 0 } && !Obs.Scenes.Contains(saved)) CountdownScenes.Add(new SceneOption(saved, saved));
        _countdownScene = CountdownScenes.FirstOrDefault(o => o.Value == (saved ?? "")) ?? CountdownScenes[0];
        OnPropertyChanged(nameof(CountdownScene));
        _syncingScene = false;
    }
}
