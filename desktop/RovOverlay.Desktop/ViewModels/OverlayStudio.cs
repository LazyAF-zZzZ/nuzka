using System.Collections.ObjectModel;
using System.IO;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using RovOverlay.Desktop.Core;
using RovOverlay.Desktop.Services;

namespace RovOverlay.Desktop.ViewModels;

// The Overlay screen (P3, the Overlay studio): the looks row, then every graphic as a captured picture. A click opens
// that graphic's editor inside the app (OverlayEditorViewModel). Looks live in the backend (server/domain/look.ts):
// the built-in ones, plus the theme library, where a saved look is a library theme with its look block.
public sealed class OverlayViewModel : ObservableObject
{
    private readonly AppServices _services;
    private readonly Debouncer _designChanged = new(1200);
    private CancellationTokenSource? _capture;
    private string _design = "";
    private bool _shown, _stale = true, _capturing;

    public OverlayViewModel(AppServices services, ShellViewModel shell)
    {
        _services = services;
        Shell = shell;
        Graphics = shell.ObsSources.Select(row => new GraphicCard(row, this)).ToList();
        SaveLookCommand = new AsyncRelayCommand(SaveLookAsync);
        ImportLookCommand = new AsyncRelayCommand(ImportLookAsync);
        ExportLookCommand = new AsyncRelayCommand(ExportLookAsync);
        RefreshPicturesCommand = new RelayCommand(() => { _stale = true; StartCapture(); });
        OpenSoundCommand = new RelayCommand(() => shell.Open(new SoundViewModel(services, shell)));
        // Pictures follow the design, never the match: a pick on air must not start sixteen captures.
        services.StateUpdated += state =>
        {
            var design = DesignOf(state);
            if (design == _design) return;
            var first = _design.Length == 0;
            _design = design;
            if (first) return;
            _stale = true;
            _designChanged.Run(() => { _ = LoadLooksAsync(); StartCapture(); });
        };
        if (services.LastState is { } last) _design = DesignOf(last);
        services.ConnectionChanged += up => { if (up) _ = LoadLooksAsync(); };
        Loc.Instance.Changed += () => { foreach (var look in Looks) look.Rename(); };
        UiMode.Changed += () => { foreach (var look in Looks) look.ModeChanged(); };
        _ = LoadLooksAsync();
    }

    public ShellViewModel Shell { get; }
    public IReadOnlyList<GraphicCard> Graphics { get; }
    public ObservableCollection<LookItem> Looks { get; } = new();
    public ICommand SaveLookCommand { get; }
    public ICommand ImportLookCommand { get; }
    public ICommand ExportLookCommand { get; }
    public ICommand RefreshPicturesCommand { get; }
    public ICommand OpenSoundCommand { get; }

    public bool IsCapturing
    {
        get => _capturing;
        private set => Set(ref _capturing, value);
    }

    // The keys that change how a graphic looks (the same family as DESIGN_KEYS in server/domain/settings.ts).
    private static string DesignOf(JsonNode state)
    {
        string[] keys = ["theme", "broadcast", "layout", "fonts", "skin", "textures", "draftFx", "draftShowTag", "overlaySize",
            "teamListStyle", "teamListColumns"];
        return string.Join("|", keys.Select(k => k == "broadcast"
            ? $"{state[k]?["colours"]?.ToJsonString()}{state[k]?["background"]?.ToJsonString()}{state[k]?["sceneBackgrounds"]?.ToJsonString()}"
            : state[k]?.ToJsonString()));
    }

    // ---- Pictures --------------------------------------------------------------------------------------------------

    // Captured only while the screen is open: the hidden browser costs a little CPU, and the operator on Live needs it.
    public void SetShown(bool shown)
    {
        _shown = shown;
        if (shown) StartCapture();
        else _capture?.Cancel();
    }

    private void StartCapture()
    {
        if (!_shown || !_stale) return;
        _capture?.Cancel();
        var cts = _capture = new CancellationTokenSource();
        _ = CaptureAllAsync(cts.Token);
    }

    private async Task CaptureAllAsync(CancellationToken ct)
    {
        IsCapturing = true;
        try
        {
            var big = Shell.OverlaySizeText == "1440p";
            foreach (var card in Graphics)
            {
                var (w, h) = card.Is1440 || big ? (2560, 1440) : (1920, 1080);
                var picture = await PreviewCapture.Instance.CaptureAsync(card.Row.Url, w, h, ct);
                if (picture is not null) card.Picture = picture;
            }
            _stale = false;
        }
        catch (OperationCanceledException) { }
        finally
        {
            if (!ct.IsCancellationRequested) IsCapturing = false;
        }
    }

    // ---- Looks -----------------------------------------------------------------------------------------------------

    private sealed record LookDto(string Id, string Name, List<string>? Swatches);
    private sealed record LooksDto(List<LookDto>? BuiltIn, List<LookDto>? Saved, string? Current);

    private async Task LoadLooksAsync()
    {
        try
        {
            var dto = await _services.Api.GetAsync<LooksDto>("/api/looks");
            Looks.Clear();
            foreach (var l in dto.BuiltIn ?? []) Looks.Add(new LookItem(this, l.Id, l.Name, l.Swatches, builtIn: true, l.Id == dto.Current));
            foreach (var l in dto.Saved ?? []) Looks.Add(new LookItem(this, l.Id, l.Name, l.Swatches, builtIn: false, l.Id == dto.Current));
        }
        catch (Exception)
        {
            // not connected yet: ConnectionChanged loads them when the backend is up
        }
    }

    internal async Task ApplyAsync(LookItem look)
    {
        var path = look.IsBuiltIn ? $"/api/looks/{Uri.EscapeDataString(look.Id)}/apply" : $"/api/draft-themes/{Uri.EscapeDataString(look.Id)}/apply";
        await _services.Api.PostAsync<JsonNode>(path, null);
        foreach (var l in Looks) l.IsCurrent = l == look;
    }

    internal async Task DeleteAsync(LookItem look)
    {
        if (!Dialogs.Confirm(Loc.F("Looks.DeleteTitle", look.Name), [Loc.T("Looks.DeleteBody")], Loc.T("Common.Delete"), danger: true)) return;
        await _services.Api.DeleteAsync<JsonNode>($"/api/draft-themes/{Uri.EscapeDataString(look.Id)}");
        await LoadLooksAsync();
    }

    private async Task SaveLookAsync()
    {
        var name = Loc.F("Looks.SavedName", DateTime.Now.ToString("d MMM HH:mm"));
        await _services.Api.PostAsync<JsonNode>("/api/draft-themes/current", new { name });
        await LoadLooksAsync();
        Toasts.Info(Loc.F("Looks.Saved", name));
    }

    // A look file, or a draft theme from Nuzka 3: the same format, a theme simply has no look block.
    private async Task ImportLookAsync()
    {
        var path = Dialogs.PickOpen(Loc.T("Looks.FileFilter"));
        if (path is null) return;
        await _services.Api.PostBytesAsync<JsonNode>("/api/draft-themes?apply=1", await File.ReadAllBytesAsync(path), "application/json");
        await LoadLooksAsync();
        Toasts.Info(Loc.T("Looks.Imported"));
    }

    private async Task ExportLookAsync()
    {
        var path = Dialogs.PickSave($"nuzka-look-{DateTime.Now:yyyy-MM-dd}.json", Loc.T("Looks.FileFilter"));
        if (path is null) return;
        await File.WriteAllTextAsync(path, await _services.Api.GetTextAsync("/api/draft-theme"));
        Toasts.Info(Loc.T("Looks.Exported"));
    }

    // ---- The editor --------------------------------------------------------------------------------------------------

    internal void Edit(GraphicCard card) => Shell.Open(new OverlayEditorViewModel(Shell, card.Row));
}

// One graphic on the Overlay screen: its OBS row (name, address, Copy) plus the picture taken of it.
public sealed class GraphicCard : ObservableObject
{
    private BitmapSource? _picture;

    public GraphicCard(ObsSourceRow row, OverlayViewModel owner)
    {
        Row = row;
        EditCommand = new RelayCommand(() => owner.Edit(this));
    }

    public ObsSourceRow Row { get; }
    public bool Is1440 => Row.Url.Contains("/overlay-1440", StringComparison.Ordinal);
    public string SizeChip => Is1440 ? "1440p" : Row.SizeText.StartsWith("1920", StringComparison.Ordinal) ? "1080p" : "";
    public bool HasSizeChip => SizeChip.Length > 0;
    public ICommand EditCommand { get; }

    public BitmapSource? Picture
    {
        get => _picture;
        set
        {
            if (Set(ref _picture, value)) OnPropertyChanged(nameof(HasPicture));
        }
    }

    public bool HasPicture => _picture is not null;
}

// A look button: its colours, its name (the built-in ones in the app's language), and whether it is on screen now.
public sealed class LookItem : ObservableObject
{
    private static readonly BrushConverter Brushes = new();
    private readonly string _serverName;
    private bool _isCurrent;

    public LookItem(OverlayViewModel owner, string id, string name, List<string>? swatches, bool builtIn, bool current)
    {
        Id = id;
        _serverName = name;
        IsBuiltIn = builtIn;
        _isCurrent = current;
        Swatches = (swatches ?? []).Select(hex =>
        {
            try { return (Brush)Brushes.ConvertFromString(hex)!; }
            catch (FormatException) { return System.Windows.Media.Brushes.Gray; }
        }).ToList();
        ApplyCommand = new AsyncRelayCommand(() => owner.ApplyAsync(this));
        DeleteCommand = new AsyncRelayCommand(() => owner.DeleteAsync(this), () => !IsBuiltIn);
    }

    public string Id { get; }
    public bool IsBuiltIn { get; }
    public string Name => IsBuiltIn ? Loc.T("Look." + Id) : (_serverName.Length > 0 ? _serverName : Loc.T("Looks.Unnamed"));
    public IReadOnlyList<Brush> Swatches { get; }
    public ICommand ApplyCommand { get; }
    public ICommand DeleteCommand { get; }
    // Deleting a saved look is a Pro control; built-in looks can't be deleted.
    public bool CanDelete => !IsBuiltIn && UiMode.IsPro;

    public bool IsCurrent
    {
        get => _isCurrent;
        set => Set(ref _isCurrent, value);
    }

    public void Rename() => OnPropertyChanged(nameof(Name));
    public void ModeChanged() => OnPropertyChanged(nameof(CanDelete));
}

// The editor inside the app: the graphic's own page with edit=1 in WebView2 (OverlayEditorView). The On air panel folds
// to its strip here, as on Live. Easy/Pro and the language reach the page through the address, so a switch reloads it;
// the editor saves as it goes, so a reload loses nothing.
public sealed class OverlayEditorViewModel : ObservableObject, IClosablePage
{
    private readonly ObsSourceRow _row;

    public OverlayEditorViewModel(ShellViewModel shell, ObsSourceRow row)
    {
        Shell = shell;
        _row = row;
        BackCommand = new RelayCommand(shell.Back);
        OpenInBrowserCommand = new RelayCommand(() => Browser.Open(Url));
        UiMode.Changed += Changed;
        Loc.Instance.Changed += Changed;
    }

    public ShellViewModel Shell { get; }
    public string Title => _row.Name;
    public string Url => OverlayUrls.Editor(_row.Url, Loc.Instance.Language, UiMode.Current);
    public ICommand BackCommand { get; }
    public ICommand OpenInBrowserCommand { get; }

    private void Changed() => OnPropertyChanged(nameof(Url));

    public void OnClosed()
    {
        UiMode.Changed -= Changed;
        Loc.Instance.Changed -= Changed;
    }
}
