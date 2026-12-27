using System.Collections.Concurrent;
using System.IO;
using System.Net.WebSockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace RovOverlay.Desktop.Services;

// A refusal from OBS or the connection itself. Code: "refused" (nothing listening), "password" (OBS wants one, or it
// was wrong), "closed" (OBS went away mid-request), "failed" (OBS answered a request with an error; Message says why).
public sealed class ObsException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}

// obs-websocket 5 (built into OBS 28 and later) over .NET's own ClientWebSocket, so no package. Hello → Identify (with
// the password answer when OBS asks for one) → Identified, then requests matched to answers by id. No WPF in here, so
// RovOverlay.Desktop.Checks runs it against a fake OBS.
public sealed class ObsClient : IAsyncDisposable
{
    // Scenes (4), Inputs (8) and SceneItems (128): enough to follow the screen on air, mute and graphic switches.
    private const int EventSubscriptions = 4 | 8 | 128;
    private readonly ClientWebSocket _socket = new();
    private readonly ConcurrentDictionary<string, TaskCompletionSource<JsonObject>> _pending = new();
    private readonly SemaphoreSlim _send = new(1, 1);
    private readonly CancellationTokenSource _stop = new();
    private int _nextId;

    public string? ObsVersion { get; private set; }
    public bool IsConnected => _socket.State == WebSocketState.Open;

    // Raised on a background thread: callers marshal to the UI themselves.
    public event Action<string, JsonObject?>? EventReceived;
    public event Action? Closed;

    // The answer OBS expects for its password challenge (obs-websocket 5 protocol, "Creating an authentication string").
    public static string AuthAnswer(string password, string salt, string challenge)
    {
        var secret = Convert.ToBase64String(SHA256.HashData(Encoding.UTF8.GetBytes(password + salt)));
        return Convert.ToBase64String(SHA256.HashData(Encoding.UTF8.GetBytes(secret + challenge)));
    }

    public static async Task<ObsClient> ConnectAsync(string host, int port, string? password, TimeSpan timeout)
    {
        var client = new ObsClient();
        using var limit = new CancellationTokenSource(timeout);
        try
        {
            await client._socket.ConnectAsync(new Uri($"ws://{host}:{port}"), limit.Token);
            var hello = await client.ReceiveAsync(limit.Token) ?? throw new ObsException("refused", "OBS closed the connection");
            var d = hello["d"] as JsonObject;
            client.ObsVersion = (string?)d?["obsWebSocketVersion"];
            var identify = new JsonObject { ["rpcVersion"] = 1, ["eventSubscriptions"] = EventSubscriptions };
            if (d?["authentication"] is JsonObject auth)
            {
                if (string.IsNullOrEmpty(password)) throw new ObsException("password", "OBS asks for a password");
                identify["authentication"] = AuthAnswer(password, (string?)auth["salt"] ?? "", (string?)auth["challenge"] ?? "");
            }
            await client.SendAsync(new JsonObject { ["op"] = 1, ["d"] = identify }, limit.Token);
            // A wrong password: OBS closes the socket (code 4009) instead of answering.
            var identified = await client.ReceiveAsync(limit.Token);
            if (identified is null || (int?)identified["op"] != 2) throw new ObsException("password", "OBS did not accept the password");
        }
        catch (ObsException)
        {
            await client.DisposeAsync();
            throw;
        }
        catch (Exception error)
        {
            await client.DisposeAsync();
            throw new ObsException("refused", error.Message);
        }
        _ = client.ReadLoopAsync();
        return client;
    }

    // One request. Throws ObsException("failed") when OBS says no, with OBS's own comment.
    public async Task<JsonObject> RequestAsync(string type, object? data = null)
    {
        if (!IsConnected) throw new ObsException("closed", "OBS is not connected");
        var id = Interlocked.Increment(ref _nextId).ToString();
        var answer = new TaskCompletionSource<JsonObject>(TaskCreationOptions.RunContinuationsAsynchronously);
        _pending[id] = answer;
        var d = new JsonObject { ["requestType"] = type, ["requestId"] = id };
        if (data is not null) d["requestData"] = data as JsonNode ?? JsonSerializer.SerializeToNode(data);
        try
        {
            await SendAsync(new JsonObject { ["op"] = 6, ["d"] = d }, _stop.Token);
            var reply = await answer.Task.WaitAsync(TimeSpan.FromSeconds(10));
            var status = reply["requestStatus"] as JsonObject;
            if (status?["result"]?.GetValue<bool>() != true)
                throw new ObsException("failed", $"{type}: {(string?)status?["comment"] ?? "code " + status?["code"]}");
            return reply["responseData"] as JsonObject ?? new JsonObject();
        }
        catch (TimeoutException)
        {
            throw new ObsException("closed", $"{type}: OBS did not answer");
        }
        finally
        {
            _pending.TryRemove(id, out _);
        }
    }

    private async Task SendAsync(JsonObject message, CancellationToken token)
    {
        var bytes = Encoding.UTF8.GetBytes(message.ToJsonString());
        await _send.WaitAsync(token);
        try { await _socket.SendAsync(bytes, WebSocketMessageType.Text, true, token); }
        finally { _send.Release(); }
    }

    private async Task<JsonObject?> ReceiveAsync(CancellationToken token)
    {
        var buffer = new byte[16 * 1024];
        using var message = new MemoryStream();
        while (true)
        {
            var part = await _socket.ReceiveAsync(buffer, token);
            if (part.MessageType == WebSocketMessageType.Close) return null;
            message.Write(buffer, 0, part.Count);
            if (part.EndOfMessage) break;
        }
        return JsonNode.Parse(message.ToArray()) as JsonObject;
    }

    private async Task ReadLoopAsync()
    {
        try
        {
            while (IsConnected)
            {
                var message = await ReceiveAsync(_stop.Token);
                if (message is null) break;
                if (message["d"] is not JsonObject d) continue;
                var op = (int?)message["op"];
                if (op == 7 && d["requestId"]?.GetValue<string>() is { } id && _pending.TryGetValue(id, out var waiting))
                    waiting.TrySetResult(d);
                else if (op == 5 && d["eventType"]?.GetValue<string>() is { } type)
                    EventReceived?.Invoke(type, d["eventData"] as JsonObject);
            }
        }
        catch
        {
            // OBS closed or the network dropped: same outcome as a clean close.
        }
        foreach (var waiting in _pending.Values) waiting.TrySetException(new ObsException("closed", "OBS closed the connection"));
        Closed?.Invoke();
    }

    public async ValueTask DisposeAsync()
    {
        _stop.Cancel();
        try
        {
            if (_socket.State == WebSocketState.Open)
            {
                using var quick = new CancellationTokenSource(TimeSpan.FromSeconds(1));
                await _socket.CloseAsync(WebSocketCloseStatus.NormalClosure, "bye", quick.Token);
            }
        }
        catch { /* already gone */ }
        _socket.Dispose();
    }
}

// One Nuzka graphic as "Add all to OBS" makes it: the name OBS shows, its address and its size.
public sealed record ObsGraphic(string Name, string Url, int Width, int Height, bool Visible);

// A browser source in OBS and its address.
public sealed record ObsBrowserSource(string Name, string Url);

// What a sound fix did: the graphics changed and whether one of them is in the screen on air.
public sealed record ObsSoundFix(List<string> Fixed, bool InProgramScene);

// The things Nuzka does in OBS, written against a client so Checks can drive them against a fake OBS.
public static class ObsActions
{
    public const string SceneName = "Nuzka";
    public const string NamePrefix = "Nuzka · ";

    public static async Task<List<string>> SceneNamesAsync(ObsClient obs) =>
        ((await obs.RequestAsync("GetSceneList"))["scenes"] as JsonArray ?? [])
        .Select(s => (string?)s?["sceneName"]).OfType<string>().Reverse().ToList(); // OBS lists the bottom scene first

    public static async Task<string?> ProgramSceneAsync(ObsClient obs) =>
        (await obs.RequestAsync("GetCurrentProgramScene")) is var r
            ? (string?)r["sceneName"] ?? (string?)r["currentProgramSceneName"] // the second is the older, deprecated name
            : null;

    public static Task SwitchSceneAsync(ObsClient obs, string scene) =>
        obs.RequestAsync("SetCurrentProgramScene", new { sceneName = scene });

    public static async Task<List<ObsBrowserSource>> BrowserSourcesAsync(ObsClient obs)
    {
        var inputs = (await obs.RequestAsync("GetInputList", new { inputKind = "browser_source" }))["inputs"] as JsonArray ?? [];
        var list = new List<ObsBrowserSource>();
        foreach (var name in inputs.Select(i => (string?)i?["inputName"]).OfType<string>())
        {
            var settings = (await obs.RequestAsync("GetInputSettings", new { inputName = name }))["inputSettings"];
            list.Add(new ObsBrowserSource(name, (string?)settings?["url"] ?? ""));
        }
        return list;
    }

    // "Add all to OBS": a screen called Nuzka with every graphic at its size. A graphic already there (same name) gets
    // its address and size refreshed, never a second copy. Only the draft graphic starts visible, so the graphics do not
    // all sit on top of each other; the operator shows the rest from Live.
    public static async Task<(int Added, int Updated)> AddAllAsync(ObsClient obs, IReadOnlyList<ObsGraphic> graphics, string soundUrl)
    {
        if (!(await SceneNamesAsync(obs)).Contains(SceneName)) await obs.RequestAsync("CreateScene", new { sceneName = SceneName });
        var existing = (await BrowserSourcesAsync(obs)).Select(s => s.Name).ToHashSet();
        int added = 0, updated = 0;
        foreach (var g in graphics)
        {
            var settings = BrowserSettings(g.Url, g.Width, g.Height, g.Url == soundUrl);
            if (existing.Contains(g.Name))
            {
                await obs.RequestAsync("SetInputSettings", new JsonObject { ["inputName"] = g.Name, ["inputSettings"] = settings, ["overlay"] = true });
                updated++;
                continue;
            }
            await obs.RequestAsync("CreateInput", new JsonObject
            {
                ["sceneName"] = SceneName, ["inputName"] = g.Name, ["inputKind"] = "browser_source",
                ["inputSettings"] = settings, ["sceneItemEnabled"] = g.Visible
            });
            added++;
        }
        return (added, updated);
    }

    // OBS's own labels: reroute_audio is "Control audio via OBS", shutdown is "Shutdown source when not visible".
    private static JsonObject BrowserSettings(string url, int width, int height, bool sound) => new()
    {
        ["url"] = url, ["width"] = width, ["height"] = height, ["reroute_audio"] = sound, ["shutdown"] = false
    };

    // A local address on another port, rewritten to this one; null when the address is not a local page on that port.
    public static string? MovePort(string url, int from, int to)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Port != from) return null;
        if (uri.Host is not ("localhost" or "127.0.0.1" or "[::1]")) return null;
        return new UriBuilder(uri) { Port = to }.Uri.ToString();
    }

    // Sources still pointing at Nuzka 3's port (3000): Nuzka 4 serves the same graphics on its own port.
    public static async Task<List<ObsBrowserSource>> OldSourcesAsync(ObsClient obs, int oldPort = 3000) =>
        (await BrowserSourcesAsync(obs)).Where(s => MovePort(s.Url, oldPort, oldPort + 1) is not null).ToList();

    public static async Task<int> ReplacePortAsync(ObsClient obs, IEnumerable<ObsBrowserSource> sources, int oldPort, int newPort)
    {
        var count = 0;
        foreach (var source in sources)
        {
            if (MovePort(source.Url, oldPort, newPort) is not { } url) continue;
            await obs.RequestAsync("SetInputSettings", new JsonObject
            {
                ["inputName"] = source.Name, ["inputSettings"] = new JsonObject { ["url"] = url }, ["overlay"] = true
            });
            count++;
        }
        return count;
    }

    // The graphic a local address on this app's port shows, as its route ("/overlay-scene?scene=brb"): the path plus the
    // query without the switches that only change how the page behaves (sound, cache, editor, language). Null: not ours.
    public static string? Route(string url, int port)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Port != port) return null;
        if (uri.Host is not ("localhost" or "127.0.0.1" or "[::1]")) return null;
        var query = uri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries)
            .Where(p => p.Split('=')[0] is not ("sfx" or "v" or "edit" or "lang" or "mode"));
        var q = string.Join("&", query);
        return uri.AbsolutePath.TrimEnd('/').ToLowerInvariant() + (q.Length > 0 ? "?" + q : "");
    }

    // True when the address is the given graphic page on this app's port (query and ?sfx=1 ignored).
    public static bool IsPage(string url, int port, string path) =>
        Route(url, port) is { } route && route.Split('?')[0] == path.ToLowerInvariant();

    // The browser sources showing the sound graphic.
    public static async Task<List<ObsBrowserSource>> SoundSourcesAsync(ObsClient obs, int port, string soundPath) =>
        (await BrowserSourcesAsync(obs)).Where(s => IsPage(s.Url, port, soundPath)).ToList();

    // "Fix in OBS for me": the checklist's first two ticks set on every source showing the sound graphic (with ?sfx=1 on
    // its address), and the third (in the screen on air) checked. A second source left with sound would play every sound
    // twice, so only the first keeps ?sfx=1; the others lose it.
    public static async Task<ObsSoundFix> FixSoundAsync(ObsClient obs, int port, string soundPath, string soundUrl, string plainUrl)
    {
        var sources = await SoundSourcesAsync(obs, port, soundPath);
        var fixedNames = new List<string>();
        for (var i = 0; i < sources.Count; i++)
        {
            var settings = i == 0
                ? new JsonObject { ["url"] = soundUrl, ["reroute_audio"] = true, ["shutdown"] = false }
                : new JsonObject { ["url"] = plainUrl };
            await obs.RequestAsync("SetInputSettings", new JsonObject { ["inputName"] = sources[i].Name, ["inputSettings"] = settings, ["overlay"] = true });
            if (i == 0) fixedNames.Add(sources[i].Name);
        }
        var inProgram = false;
        if (fixedNames.Count > 0 && await ProgramSceneAsync(obs) is { } program)
            inProgram = (await SceneItemsAsync(obs, program)).Any(item => item.Source == fixedNames[0]);
        return new ObsSoundFix(fixedNames, inProgram);
    }

    // "OBS is muting it": true when OBS's mixer has the sound graphic muted. Null: no source shows it.
    public static async Task<bool?> SoundMutedAsync(ObsClient obs, int port, string soundPath)
    {
        var sources = await SoundSourcesAsync(obs, port, soundPath);
        if (sources.Count == 0) return null;
        foreach (var source in sources)
        {
            if ((await obs.RequestAsync("GetInputMute", new { inputName = source.Name }))["inputMuted"]?.GetValue<bool>() == true)
                return true;
        }
        return false;
    }

    public static async Task UnmuteSoundAsync(ObsClient obs, int port, string soundPath)
    {
        foreach (var source in await SoundSourcesAsync(obs, port, soundPath))
            await obs.RequestAsync("SetInputMute", new { inputName = source.Name, inputMuted = false });
    }

    public sealed record SceneItem(int Id, string Source, bool Enabled);

    public static async Task<List<SceneItem>> SceneItemsAsync(ObsClient obs, string scene) =>
        ((await obs.RequestAsync("GetSceneItemList", new { sceneName = scene }))["sceneItems"] as JsonArray ?? [])
        .Select(i => new SceneItem((int?)i?["sceneItemId"] ?? -1, (string?)i?["sourceName"] ?? "", i?["sceneItemEnabled"]?.GetValue<bool>() == true))
        .Where(i => i.Id >= 0).ToList();

    public static Task ShowItemAsync(ObsClient obs, string scene, int itemId, bool show) =>
        obs.RequestAsync("SetSceneItemEnabled", new { sceneName = scene, sceneItemId = itemId, sceneItemEnabled = show });
}
