using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using System.Windows;
using System.Windows.Threading;
using RovOverlay.Desktop.Core;

namespace RovOverlay.Desktop.Services;

// The app's one OBS connection (decision 4): connect and remember, reconnect after OBS restarts, follow the screen on
// air and which graphics it shows, the sound graphic's mute, and the cut at countdown 0. Everything works without it:
// screens fall back to copy-the-link and the manual checklist when IsConnected is false.
public sealed class ObsService
{
    private static readonly byte[] Entropy = Encoding.UTF8.GetBytes("Nuzka4.obs");
    private readonly AppServices _services;
    private readonly bool _autoConnect;
    private readonly DispatcherTimer _retry = new() { Interval = TimeSpan.FromSeconds(5) };
    private readonly DispatcherTimer _countdown = new();
    private readonly Debouncer _refresh = new(250);
    private ObsClient? _client;
    private bool _userDisconnected;
    private bool _connecting;
    private long? _countdownEndsAt;

    // autoConnect: false for --port test copies, which must never reach the operator's real OBS by themselves.
    public ObsService(AppServices services, bool autoConnect)
    {
        _services = services;
        _autoConnect = autoConnect;
        _retry.Tick += async (_, _) => await RetryAsync();
        _countdown.Tick += async (_, _) => await CountdownDoneAsync();
        services.StateUpdated += OnState;
        services.SoundStatusChanged += _ => RefreshSoon();
    }

    public bool IsConnected => _client?.IsConnected == true;
    public string? Version => _client?.ObsVersion;
    public string? ProgramScene { get; private set; }
    public IReadOnlyList<string> Scenes { get; private set; } = [];
    // Route ("/overlay-scoreboard") → its item in the screen on air. A graphic not in that screen has no entry.
    public IReadOnlyDictionary<string, ObsActions.SceneItem> ProgramItems { get; private set; } = new Dictionary<string, ObsActions.SceneItem>();
    // Sources still on Nuzka 3's port 3000.
    public IReadOnlyList<ObsBrowserSource> OldSources { get; private set; } = [];
    // The sound graphic muted in OBS's mixer (true), not muted (false), or not in OBS at all (null).
    public bool? SoundMuted { get; private set; }

    public event Action? Changed;

    public string Host => _services.Settings.ObsHost;
    public int Port => _services.Settings.ObsPort;
    public bool HasSavedPassword => _services.Settings.ObsPasswordProtected is { Length: > 0 };

    // ---- password, DPAPI ------------------------------------------------------------------------------------------

    public static string Protect(string password) =>
        Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(password), Entropy, DataProtectionScope.CurrentUser));

    public static string? Unprotect(string? stored)
    {
        if (string.IsNullOrEmpty(stored)) return null;
        try { return Encoding.UTF8.GetString(ProtectedData.Unprotect(Convert.FromBase64String(stored), Entropy, DataProtectionScope.CurrentUser)); }
        catch (Exception) { return null; } // another Windows user's or PC's settings: ask again
    }

    // ---- connect ----------------------------------------------------------------------------------------------------

    public async Task StartAsync()
    {
        if (_autoConnect && _services.Settings.ObsAutoConnect) await TryConnectAsync(Host, Port, Unprotect(_services.Settings.ObsPasswordProtected), quiet: true);
    }

    // password null: use the saved one. Returns false and says why in a toast (unless quiet).
    public async Task<bool> ConnectAsync(string host, int port, string? password)
    {
        _userDisconnected = false;
        password ??= Unprotect(_services.Settings.ObsPasswordProtected);
        if (!await TryConnectAsync(host, port, password, quiet: false)) return false;
        var settings = _services.Settings;
        settings.ObsHost = host;
        settings.ObsPort = port;
        settings.ObsPasswordProtected = string.IsNullOrEmpty(password) ? null : Protect(password);
        settings.ObsAutoConnect = true;
        settings.Save();
        return true;
    }

    public async Task DisconnectAsync()
    {
        _userDisconnected = true;
        _retry.Stop();
        _services.Settings.ObsAutoConnect = false;
        _services.Settings.Save();
        if (_client is { } client)
        {
            _client = null;
            await client.DisposeAsync();
        }
        Changed?.Invoke();
    }

    private async Task<bool> TryConnectAsync(string host, int port, string? password, bool quiet)
    {
        if (_connecting || IsConnected) return IsConnected;
        _connecting = true;
        try
        {
            var client = await ObsClient.ConnectAsync(host, port, password, TimeSpan.FromSeconds(4));
            var ui = Application.Current.Dispatcher;
            client.Closed += () => ui.InvokeAsync(() => OnClosed(client));
            client.EventReceived += (type, _) => ui.InvokeAsync(() => OnEvent(type));
            _client = client;
            _retry.Stop();
            await RefreshAsync();
            if (!quiet) Toasts.Info(Loc.F("Obs.Connected", client.ObsVersion ?? "5"));
            return true;
        }
        catch (ObsException error)
        {
            if (!quiet) Toasts.Error(Loc.T("Obs.Err." + error.Code));
            return false;
        }
        finally
        {
            _connecting = false;
            Changed?.Invoke();
        }
    }

    private void OnClosed(ObsClient client)
    {
        if (!ReferenceEquals(client, _client)) return;
        _client = null;
        ProgramItems = new Dictionary<string, ObsActions.SceneItem>();
        SoundMuted = null;
        Changed?.Invoke();
        // OBS restarted or closed mid-event: keep trying quietly until it is back or the operator says Disconnect.
        if (!_userDisconnected)
        {
            Toasts.Error(Loc.T("Obs.Lost"));
            _retry.Start();
        }
    }

    private async Task RetryAsync()
    {
        if (_userDisconnected || IsConnected) { _retry.Stop(); return; }
        if (await TryConnectAsync(Host, Port, Unprotect(_services.Settings.ObsPasswordProtected), quiet: true))
            Toasts.Info(Loc.F("Obs.Connected", Version ?? "5"));
    }

    private void OnEvent(string type)
    {
        if (type is "CurrentProgramSceneChanged" or "SceneListChanged" or "SceneItemEnableStateChanged" or "SceneItemCreated"
            or "SceneItemRemoved" or "InputMuteStateChanged" or "InputSettingsChanged" or "InputCreated" or "InputRemoved"
            or "InputNameChanged" or "SceneNameChanged")
            RefreshSoon();
    }

    private void RefreshSoon() => _refresh.Run(() => _ = RefreshAsync());

    // Re-read what the screens show: scenes, the screen on air and its graphics, old sources and the sound mute.
    public async Task RefreshAsync()
    {
        if (_client is not { IsConnected: true } obs) return;
        try
        {
            Scenes = await ObsActions.SceneNamesAsync(obs);
            ProgramScene = await ObsActions.ProgramSceneAsync(obs);
            var sources = await ObsActions.BrowserSourcesAsync(obs);
            var port = _services.Backend.BaseUri.Port;
            OldSources = sources.Where(s => ObsActions.MovePort(s.Url, 3000, port) is not null).ToList();
            var routes = sources.Select(s => (s.Name, Route: ObsActions.Route(s.Url, port))).Where(s => s.Route is not null)
                .ToDictionary(s => s.Name, s => s.Route!);
            var items = new Dictionary<string, ObsActions.SceneItem>();
            if (ProgramScene is { } scene)
            {
                foreach (var item in await ObsActions.SceneItemsAsync(obs, scene))
                    if (routes.TryGetValue(item.Source, out var route)) items.TryAdd(route, item);
            }
            ProgramItems = items;
            SoundMuted = await ObsActions.SoundMutedAsync(obs, port, SoundPath);
        }
        catch (ObsException)
        {
            // Closed mid-read: OnClosed resets the picture.
        }
        Changed?.Invoke();
    }

    // ---- actions ----------------------------------------------------------------------------------------------------

    public string SoundGraphic => J.Str(_services.LastState?["sfx"]?["graphic"]) is { Length: > 0 } g ? g : "overlay";
    public string SoundPath => "/" + SoundGraphic;

    // Runs one OBS action with the toast on failure; false when not connected or OBS said no.
    public async Task<T?> RunAsync<T>(Func<ObsClient, Task<T>> action)
    {
        if (_client is not { IsConnected: true } obs)
        {
            Toasts.Error(Loc.T("Obs.NotConnected"));
            return default;
        }
        try
        {
            var result = await action(obs);
            await RefreshAsync();
            return result;
        }
        catch (ObsException error)
        {
            Toasts.Error(error.Code == "failed" ? Loc.F("Obs.Err.failed", error.Message) : Loc.T("Obs.Err." + error.Code));
            return default;
        }
    }

    public Task ShowGraphicAsync(string route, bool show) => RunAsync(async obs =>
    {
        if (ProgramScene is { } scene && ProgramItems.TryGetValue(route, out var item))
            await ObsActions.ShowItemAsync(obs, scene, item.Id, show);
        return true;
    });

    public Task SwitchSceneAsync(string scene) => RunAsync(async obs =>
    {
        await ObsActions.SwitchSceneAsync(obs, scene);
        return true;
    });

    // ---- countdown 0 → cut to the chosen screen ------------------------------------------------------------------

    private void OnState(JsonNode state)
    {
        var endsAt = state["broadcast"]?["countdown"]?["endsAt"] is JsonValue v && v.TryGetValue<double>(out var ms) ? (long)ms : (long?)null;
        if (endsAt == _countdownEndsAt) return;
        _countdownEndsAt = endsAt;
        _countdown.Stop();
        if (endsAt is not { } end) return;
        var left = DateTimeOffset.FromUnixTimeMilliseconds(end) - DateTimeOffset.UtcNow;
        // Already at zero when first seen (the app just started, or the countdown was stopped and restarted late): no cut.
        if (left <= TimeSpan.Zero) return;
        _countdown.Interval = left;
        _countdown.Start();
    }

    private async Task CountdownDoneAsync()
    {
        _countdown.Stop();
        if (_services.Settings.ObsCountdownScene is not { Length: > 0 } scene || !IsConnected) return;
        if (ProgramScene == scene) return;
        if (await RunAsync(async obs => { await ObsActions.SwitchSceneAsync(obs, scene); return true; }))
            Toasts.Info(Loc.F("Obs.CountdownCut", scene));
    }

    public void SetCountdownScene(string? scene)
    {
        _services.Settings.ObsCountdownScene = string.IsNullOrEmpty(scene) ? null : scene;
        _services.Settings.Save();
        Changed?.Invoke();
    }
}
