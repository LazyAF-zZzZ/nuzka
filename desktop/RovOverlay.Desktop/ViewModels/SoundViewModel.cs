using System.Collections.ObjectModel;
using System.IO;
using System.Text.Json.Nodes;
using System.Windows.Input;
using RovOverlay.Desktop.Core;
using RovOverlay.Desktop.Models;
using RovOverlay.Desktop.Services;

namespace RovOverlay.Desktop.ViewModels;

// GET /api/sounds (backend http/api-sounds.ts): what plays now, each slot's mode and file, the folder and the graphic.
public sealed record SoundSlotInfo(string Mode, string? UserFile, bool Nuzka);
public sealed record SoundsInfo(string? Dir, Dictionary<string, FoundSound>? Sounds, Dictionary<string, SoundSlotInfo>? Slots, string? Graphic);

// The Sound screen (S1), opened from the Overlay screen and from Live's sound card. Three slots (Pick, Ban, Last 10
// seconds), each Nuzka sound, my file or off; which graphic carries ?sfx=1; the OBS checklist; and the verdict, which
// comes from the OBS page's own report (AppServices.SoundStatus). Every file goes through the backend's upload route:
// the app never copies a sound itself, so the checks and the soundsChanged push live in one place.
public sealed class SoundViewModel : ObservableObject, IClosablePage
{
    private static readonly string[] Keys = ["pick", "ban", "timer"];
    private readonly AppServices _services;
    private SoundsInfo? _info;
    private string _graphic = "overlay";

    public SoundViewModel(AppServices services, ShellViewModel shell)
    {
        _services = services;
        Shell = shell;
        Slots = Keys.Select(k => new SoundSlotItem(this, k)).ToList();
        BackCommand = new RelayCommand(shell.Back);
        UseNuzkaCommand = new AsyncRelayCommand(UseNuzkaAsync);
        CheckCommand = new AsyncRelayCommand(CheckAsync);
        ReloadCommand = new AsyncRelayCommand(ReloadAsync);
        OpenFolderCommand = new RelayCommand(() => { if (_info?.Dir is { Length: > 0 } dir) Browser.OpenFolder(dir); });
        CopyLinkCommand = new RelayCommand(() => Clip.Copy(SoundLink, Loc.T("Sound.Copied")));
        Graphics = ["overlay", "overlay-1440"];
        FixInObsCommand = new AsyncRelayCommand(FixInObsAsync);
        UnmuteCommand = new AsyncRelayCommand(() => services.Obs.RunAsync(async obs =>
        {
            await ObsActions.UnmuteSoundAsync(obs, services.Backend.BaseUri.Port, "/" + _graphic);
            return true;
        }));
        services.Obs.Changed += OnObsChanged;
        services.SoundsChanged += OnSoundsChanged;
        services.SoundStatusChanged += OnStatus;
        services.StateUpdated += OnState;
        services.ConnectionChanged += OnConnection;
        Loc.Instance.Changed += OnLanguage;
        if (services.LastState is { } state) OnState(state);
        _ = LoadAsync();
    }

    public ShellViewModel Shell { get; }
    public IReadOnlyList<SoundSlotItem> Slots { get; }
    public IReadOnlyList<string> Graphics { get; }
    public ICommand BackCommand { get; }
    public ICommand UseNuzkaCommand { get; }
    public ICommand CheckCommand { get; }
    public ICommand ReloadCommand { get; }
    public ICommand OpenFolderCommand { get; }
    public ICommand CopyLinkCommand { get; }
    public ICommand FixInObsCommand { get; }
    public ICommand UnmuteCommand { get; }

    // ---- OBS (P5) -------------------------------------------------------------------------------------------------

    public bool ObsConnected => _services.Obs.IsConnected;
    public bool ObsMuted => _services.Obs.IsConnected && _services.Obs.SoundMuted == true;

    // Ticks "Control audio via OBS", unticks "Shutdown source when not visible" and puts ?sfx=1 on the graphic, on every
    // OBS source showing the sound graphic (one keeps the sound), then says whether it is in the screen on air.
    private async Task FixInObsAsync()
    {
        var port = _services.Backend.BaseUri.Port;
        var fix = await _services.Obs.RunAsync(obs => ObsActions.FixSoundAsync(obs, port, "/" + _graphic, SoundLink, _services.Url("/" + _graphic)));
        if (fix is null) return;
        if (fix.Fixed.Count == 0) Toasts.Error(Loc.T("Sound.FixNone"));
        else if (fix.InProgramScene) Toasts.Info(Loc.F("Sound.Fixed", fix.Fixed[0]));
        else Toasts.Error(Loc.F("Sound.FixedNotOnAir", fix.Fixed[0]));
        await CheckAsync();
    }

    private void OnObsChanged()
    {
        OnPropertyChanged(nameof(ObsConnected));
        OnPropertyChanged(nameof(ObsMuted));
    }

    // ---- which graphic --------------------------------------------------------------------------------------------

    public bool Is1080
    {
        get => _graphic == "overlay";
        set { if (value) _ = SetGraphicAsync("overlay"); }
    }

    public bool Is1440
    {
        get => _graphic == "overlay-1440";
        set { if (value) _ = SetGraphicAsync("overlay-1440"); }
    }

    public string SoundLink => _services.Url(OverlayUrls.WithSound("/" + _graphic, _graphic));

    private async Task SetGraphicAsync(string graphic)
    {
        if (graphic == _graphic) return;
        await Post("/api/sounds/settings", new { graphic });
    }

    // ---- the verdict ----------------------------------------------------------------------------------------------

    public SoundStatus? Status => _services.SoundStatus;
    public bool IsDouble => Status?.State == "double";
    public bool IsWorking => Status is { Verdict: "working" } && !IsDouble;
    public string VerdictText => IsDouble ? Loc.T("Sound.Double")
        : Status is null ? Loc.T("Sound.Verdict.notchecked")
        : Loc.T("Sound.Verdict." + Status.Verdict);
    public string VerdictDetail => string.Join("   ", new[]
    {
        Status is { BrowserTabs: > 0 } s1 ? Loc.F("Sound.AlsoTab", s1.BrowserTabs) : null,
        Status is { Inactive: > 0 } s2 ? Loc.F("Sound.Hidden", s2.Inactive) : null
    }.Where(t => t is not null));
    public bool HasVerdictDetail => VerdictDetail.Length > 0;

    // Pro's sound check: one line per slot, as the page itself decoded it.
    public IReadOnlyList<string> CheckLines => Status?.Decoded is not { Count: > 0 } decoded ? [] :
        Keys.Where(decoded.ContainsKey).Select(k => $"{Loc.T("Sound.Slot." + k)}: {Loc.T("Sound.Decoded." + decoded[k])}").ToList();

    // ---- loading --------------------------------------------------------------------------------------------------

    internal SoundsInfo? Info => _info;

    private async Task LoadAsync()
    {
        try
        {
            Apply(await _services.Api.GetAsync<SoundsInfo>("/api/sounds"));
        }
        catch (Exception)
        {
            // not connected yet: ConnectionChanged loads it
        }
    }

    private void Apply(SoundsInfo info)
    {
        _info = info;
        foreach (var slot in Slots) slot.Refresh();
    }

    internal async Task Post(string path, object body)
    {
        try { Apply(await _services.Api.PostAsync<SoundsInfo>(path, body)); }
        catch (Exception error) { Toasts.Error(error.Message); }
    }

    internal async Task UploadAsync(SoundSlotItem slot, string file)
    {
        try
        {
            var bytes = await File.ReadAllBytesAsync(file);
            Apply(await _services.Api.PostBytesAsync<SoundsInfo>($"/api/sounds/{slot.Key}", bytes, "application/octet-stream"));
            Toasts.Info(Loc.F("Sound.Uploaded", slot.Title));
        }
        catch (Exception error)
        {
            Toasts.Error(error.Message);
        }
    }

    internal async Task RemoveAsync(SoundSlotItem slot)
    {
        try
        {
            Apply(await _services.Api.DeleteAsync<SoundsInfo>($"/api/sounds/{slot.Key}"));
            Toasts.Info(Loc.F("Sound.Removed", slot.Title));
        }
        catch (Exception error)
        {
            Toasts.Error(error.Message);
        }
    }

    // "Use Nuzka sounds": every empty slot (my file with no file) goes to Nuzka sound. Nothing is copied, so an update
    // can change Nuzka's sounds without touching the user's files. A slot set to Off was chosen, so it stays off.
    private async Task UseNuzkaAsync()
    {
        var empty = Slots.Where(s => s.Mode == "file" && !s.HasUserFile).Select(s => s.Key).ToList();
        if (empty.Count == 0)
        {
            Toasts.Info(Loc.T("Sound.NothingEmpty"));
            return;
        }
        await Post("/api/sounds/settings", new { modes = empty.ToDictionary(k => k, _ => "nuzka") });
        Toasts.Info(Loc.T("Sound.FilledEmpty"));
    }

    private async Task CheckAsync()
    {
        await _services.ReadSoundStatusAsync();
        await LoadAsync();
    }

    private async Task ReloadAsync()
    {
        await Post("/api/sounds/reload", new { });
        Toasts.Info(Loc.T("Sound.Reloaded"));
    }

    internal void PlayHere(SoundSlotItem slot)
    {
        if (_info?.Sounds?.TryGetValue(slot.Key, out var found) != true || found is null) return;
        SoundTest.Play(new Uri(_services.Url(found.Url)), slot.Volume / 100);
    }

    // Plays through the OBS page (only ?sfx=1 pages make a sound). Viewers hear it, so while a match is on air it asks.
    internal async Task TestOnStreamAsync(SoundSlotItem slot)
    {
        if (Shell.IsBroadcasting &&
            !Dialogs.Confirm(Loc.T("Sound.TestAskTitle"), [Loc.T("Sound.TestAskBody")], Loc.T("Sound.TestAskButton"))) return;
        try
        {
            var sent = await _services.Api.PostAsync<JsonNode>("/api/sounds/test", new { name = slot.Key });
            var obs = J.Int(sent?["obs"]);
            var tabs = J.Int(sent?["tabs"]);
            if (obs > 0) Toasts.Info(Loc.T("Sound.TestSent"));
            else Toasts.Error(Loc.T(tabs > 0 ? "Sound.TestTabOnly" : "Sound.TestNone"));
        }
        catch (Exception error)
        {
            Toasts.Error(error.Message);
        }
    }

    internal void SendLevel(string key, double percent) =>
        _ = _services.Socket?.EmitAsync("updateSfx", new Dictionary<string, double> { [key] = Math.Round(percent) / 100 });

    // ---- events ---------------------------------------------------------------------------------------------------

    private void OnSoundsChanged() => _ = LoadAsync();

    private void OnConnection(bool up)
    {
        if (up) _ = LoadAsync();
    }

    private void OnStatus(SoundStatus _)
    {
        foreach (var name in new[] { nameof(Status), nameof(IsDouble), nameof(IsWorking), nameof(VerdictText), nameof(VerdictDetail),
                     nameof(HasVerdictDetail), nameof(CheckLines) })
            OnPropertyChanged(name);
    }

    private void OnState(JsonNode state)
    {
        var graphic = J.Str(state["sfx"]?["graphic"]) is { Length: > 0 } g ? g : "overlay";
        if (graphic != _graphic)
        {
            _graphic = graphic;
            OnPropertyChanged(nameof(Is1080));
            OnPropertyChanged(nameof(Is1440));
            OnPropertyChanged(nameof(SoundLink));
        }
        foreach (var slot in Slots)
        {
            var level = state["sfx"]?[slot.Key] is JsonValue v && v.TryGetValue<double>(out var d) ? d : 1;
            slot.ApplyLevel(level);
        }
    }

    private void OnLanguage()
    {
        OnStatus(null!);
        foreach (var slot in Slots) slot.Refresh();
    }

    public void OnClosed()
    {
        _services.SoundsChanged -= OnSoundsChanged;
        _services.Obs.Changed -= OnObsChanged;
        _services.SoundStatusChanged -= OnStatus;
        _services.StateUpdated -= OnState;
        _services.ConnectionChanged -= OnConnection;
        Loc.Instance.Changed -= OnLanguage;
    }
}

// One slot: its mode, the file that plays, the volume, and its buttons.
public sealed class SoundSlotItem : ObservableObject
{
    private readonly SoundViewModel _owner;
    private readonly Debouncer _send = new(150);
    private double _volume = 100;

    public SoundSlotItem(SoundViewModel owner, string key)
    {
        _owner = owner;
        Key = key;
        PlayCommand = new RelayCommand(() => owner.PlayHere(this), () => CanPlay);
        TestCommand = new AsyncRelayCommand(() => owner.TestOnStreamAsync(this));
        ChooseCommand = new RelayCommand(Choose);
        RemoveCommand = new AsyncRelayCommand(() => owner.RemoveAsync(this));
    }

    public string Key { get; }
    public string Title => Loc.T("Sound.Slot." + Key);
    public string Note => Loc.T("Sound.SlotNote." + Key);
    public ICommand PlayCommand { get; }
    public ICommand TestCommand { get; }
    public ICommand ChooseCommand { get; }
    public ICommand RemoveCommand { get; }

    private SoundSlotInfo? Info => _owner.Info?.Slots?.GetValueOrDefault(Key);
    public string Mode => Info?.Mode ?? "nuzka";
    public bool HasUserFile => Info?.UserFile is not null;
    public bool CanPlay => _owner.Info?.Sounds?.ContainsKey(Key) == true;

    public bool IsNuzka { get => Mode == "nuzka"; set { if (value) _ = SetMode("nuzka"); } }
    public bool IsFile { get => Mode == "file"; set { if (value) _ = SetMode("file"); } }
    public bool IsOff { get => Mode == "off"; set { if (value) _ = SetMode("off"); } }

    private Task SetMode(string mode) => Mode == mode ? Task.CompletedTask
        : _owner.Post("/api/sounds/settings", new { modes = new Dictionary<string, string> { [Key] = mode } });

    // An empty "my file" slot shows the drop zone instead of a file row.
    public bool ShowDrop => Mode == "file" && !HasUserFile;
    public bool ShowFile => !ShowDrop;
    public string FileName => Mode switch
    {
        "file" => Info?.UserFile ?? Loc.T("Sound.NoFile"),
        "off" => Loc.T("Sound.Mode.off"),
        _ => Loc.F("Sound.NuzkaFile", Title)
    };
    public string FileNote => Mode switch
    {
        "file" => Loc.T("Sound.YourNote"),
        "off" => Loc.T("Sound.OffNote"),
        _ => Info?.Nuzka == false ? Loc.T("Sound.NoNuzka") : Loc.T("Sound.NuzkaNote")
    };
    // Pro's source chip: whose sound plays now.
    public string SourceChip => Mode switch
    {
        "file" => HasUserFile ? Loc.T("Sound.YourNote") : Loc.T("Sound.Decoded.none"),
        "off" => Loc.T("Sound.Mode.off"),
        _ => "Nuzka"
    };

    public double Volume
    {
        get => _volume;
        set
        {
            if (!Set(ref _volume, value)) return;
            OnPropertyChanged(nameof(VolumeText));
            _send.Run(() => _owner.SendLevel(Key, Volume));
        }
    }

    public string VolumeText => $"{Math.Round(Volume)}%";

    public void ApplyLevel(double level)
    {
        var percent = Math.Round(Math.Clamp(level, 0, 1) * 100);
        if (Math.Abs(percent - _volume) < 0.5) return;
        _volume = percent;
        OnPropertyChanged(nameof(Volume));
        OnPropertyChanged(nameof(VolumeText));
    }

    private void Choose()
    {
        var path = Dialogs.PickOpen(Loc.T("Sound.FileFilter"));
        if (path is not null) _ = _owner.UploadAsync(this, path);
    }

    public void Drop(string path) => _ = _owner.UploadAsync(this, path);

    public void Refresh()
    {
        foreach (var name in new[] { nameof(Title), nameof(Note), nameof(Mode), nameof(HasUserFile), nameof(CanPlay), nameof(IsNuzka),
                     nameof(IsFile), nameof(IsOff), nameof(ShowDrop), nameof(ShowFile), nameof(FileName), nameof(FileNote), nameof(SourceChip) })
            OnPropertyChanged(name);
        CommandManager.InvalidateRequerySuggested();
    }
}
