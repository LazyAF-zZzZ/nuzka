using System.Net;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json.Nodes;
using RovOverlay.Desktop.Services;

// A tiny obs-websocket 5 server: Hello with a password challenge, Identify checked, and the requests Nuzka sends,
// answered from in-memory scenes and browser sources. Enough to prove ObsClient and ObsActions end to end without OBS.
sealed class FakeObs : IAsyncDisposable
{
    public const string Password = "fake-obs-password";
    private const string Salt = "c2FsdA==", Challenge = "Y2hhbGxlbmdl";
    private readonly HttpListener _http = new();
    private readonly CancellationTokenSource _stop = new();
    public int Port { get; }
    public List<string> Scenes { get; } = ["Scene"];
    public string Program { get; set; } = "Scene";
    public Dictionary<string, JsonObject> Inputs { get; } = new();
    public Dictionary<string, bool> Muted { get; } = new();
    public Dictionary<string, List<(int Id, string Source, bool Enabled)>> Items { get; } = new() { ["Scene"] = [] };
    public List<string> Requests { get; } = new();
    private int _nextItem = 1;

    public FakeObs(int port)
    {
        Port = port;
        _http.Prefixes.Add($"http://localhost:{port}/");
        _http.Start();
        _ = AcceptAsync();
    }

    public void AddSource(string scene, string name, string url, bool enabled = true)
    {
        Inputs[name] = new JsonObject { ["url"] = url };
        Items[scene].Add((_nextItem++, name, enabled));
    }

    private async Task AcceptAsync()
    {
        while (!_stop.IsCancellationRequested)
        {
            HttpListenerContext context;
            try { context = await _http.GetContextAsync(); } catch { return; }
            if (!context.Request.IsWebSocketRequest) { context.Response.StatusCode = 400; context.Response.Close(); continue; }
            var ws = (await context.AcceptWebSocketAsync(null)).WebSocket;
            _ = ServeAsync(ws);
        }
    }

    private async Task ServeAsync(WebSocket ws)
    {
        await Send(ws, new JsonObject { ["op"] = 0, ["d"] = new JsonObject
        {
            ["obsWebSocketVersion"] = "5.9.9", ["rpcVersion"] = 1,
            ["authentication"] = new JsonObject { ["salt"] = Salt, ["challenge"] = Challenge }
        } });
        var identify = await Receive(ws);
        if ((string?)identify?["d"]?["authentication"] != ObsClient.AuthAnswer(Password, Salt, Challenge))
        {
            await ws.CloseAsync((WebSocketCloseStatus)4009, "Authentication failed", CancellationToken.None);
            return;
        }
        await Send(ws, new JsonObject { ["op"] = 2, ["d"] = new JsonObject { ["negotiatedRpcVersion"] = 1 } });
        while (ws.State == WebSocketState.Open)
        {
            var message = await Receive(ws);
            if (message?["d"] is not JsonObject d) break;
            var type = (string)d["requestType"]!;
            Requests.Add(type);
            JsonObject? data = null;
            string? error = null;
            try { data = Answer(type, d["requestData"] as JsonObject ?? new JsonObject()); }
            catch (Exception e) { error = e.Message; }
            await Send(ws, new JsonObject { ["op"] = 7, ["d"] = new JsonObject
            {
                ["requestType"] = type, ["requestId"] = (string?)d["requestId"],
                ["requestStatus"] = new JsonObject { ["result"] = error is null, ["code"] = error is null ? 100 : 600, ["comment"] = error },
                ["responseData"] = data
            } });
        }
    }

    private JsonObject Answer(string type, JsonObject q)
    {
        string S(string key) => (string?)q[key] ?? throw new Exception("missing " + key);
        switch (type)
        {
            case "GetSceneList":
                return new JsonObject
                {
                    ["currentProgramSceneName"] = Program,
                    ["scenes"] = new JsonArray(Scenes.AsEnumerable().Reverse().Select(s => (JsonNode)new JsonObject { ["sceneName"] = s }).ToArray())
                };
            case "GetCurrentProgramScene": return new JsonObject { ["currentProgramSceneName"] = Program };
            case "SetCurrentProgramScene":
                Program = Scenes.Contains(S("sceneName")) ? S("sceneName") : throw new Exception("no such scene");
                return new JsonObject();
            case "CreateScene":
                if (Scenes.Contains(S("sceneName"))) throw new Exception("scene exists");
                Scenes.Add(S("sceneName"));
                Items[S("sceneName")] = [];
                return new JsonObject();
            case "GetInputList":
                return new JsonObject { ["inputs"] = new JsonArray(Inputs.Keys.Select(n => (JsonNode)new JsonObject { ["inputName"] = n, ["inputKind"] = "browser_source" }).ToArray()) };
            case "GetInputSettings":
                return new JsonObject { ["inputSettings"] = (Inputs.TryGetValue(S("inputName"), out var i) ? i : throw new Exception("no input")).DeepClone() };
            case "SetInputSettings":
                var target = Inputs.TryGetValue(S("inputName"), out var t) ? t : throw new Exception("no input");
                foreach (var (k, v) in (JsonObject)q["inputSettings"]!) target[k] = v?.DeepClone();
                return new JsonObject();
            case "CreateInput":
                if (Inputs.ContainsKey(S("inputName"))) throw new Exception("input exists");
                Inputs[S("inputName")] = (JsonObject)q["inputSettings"]!.DeepClone();
                Items[S("sceneName")].Add((_nextItem++, S("inputName"), q["sceneItemEnabled"]?.GetValue<bool>() != false));
                return new JsonObject { ["sceneItemId"] = _nextItem - 1 };
            case "GetInputMute": return new JsonObject { ["inputMuted"] = Muted.GetValueOrDefault(S("inputName")) };
            case "SetInputMute":
                Muted[S("inputName")] = q["inputMuted"]!.GetValue<bool>();
                return new JsonObject();
            case "GetSceneItemList":
                return new JsonObject { ["sceneItems"] = new JsonArray(Items[S("sceneName")].Select(it => (JsonNode)new JsonObject
                    { ["sceneItemId"] = it.Id, ["sourceName"] = it.Source, ["sceneItemEnabled"] = it.Enabled }).ToArray()) };
            case "SetSceneItemEnabled":
                var list = Items[S("sceneName")];
                var at = list.FindIndex(it => it.Id == q["sceneItemId"]!.GetValue<int>());
                list[at] = (list[at].Id, list[at].Source, q["sceneItemEnabled"]!.GetValue<bool>());
                return new JsonObject();
            default: throw new Exception("unknown request " + type);
        }
    }

    private static Task Send(WebSocket ws, JsonObject message) =>
        ws.SendAsync(Encoding.UTF8.GetBytes(message.ToJsonString()), WebSocketMessageType.Text, true, CancellationToken.None);

    private static async Task<JsonObject?> Receive(WebSocket ws)
    {
        var buffer = new byte[64 * 1024];
        using var all = new MemoryStream();
        while (true)
        {
            WebSocketReceiveResult part;
            try { part = await ws.ReceiveAsync(buffer, CancellationToken.None); } catch { return null; }
            if (part.MessageType == WebSocketMessageType.Close) return null;
            all.Write(buffer, 0, part.Count);
            if (part.EndOfMessage) return JsonNode.Parse(all.ToArray()) as JsonObject;
        }
    }

    public ValueTask DisposeAsync()
    {
        _stop.Cancel();
        _http.Close();
        return ValueTask.CompletedTask;
    }
}

static class ObsChecks
{
    public static async Task RunAsync(Action<bool, string> check)
    {
        const int port = 3100;
        await using var obs = new FakeObs(4471);

        // No password, then a wrong one: refused with "password", never a hang.
        foreach (var bad in new string?[] { null, "wrong" })
        {
            try { await using var c = await ObsClient.ConnectAsync("localhost", obs.Port, bad, TimeSpan.FromSeconds(3)); check(false, $"obs: connected with password '{bad}'"); }
            catch (ObsException e) { check(e.Code == "password", $"obs: bad password gives 'password', got {e.Code}"); }
        }
        try { await ObsClient.ConnectAsync("localhost", 4472, null, TimeSpan.FromSeconds(3)); check(false, "obs: connected to nothing"); }
        catch (ObsException e) { check(e.Code == "refused", $"obs: nothing listening gives 'refused', got {e.Code}"); }

        await using var client = await ObsClient.ConnectAsync("localhost", obs.Port, FakeObs.Password, TimeSpan.FromSeconds(3));
        check(client.IsConnected && client.ObsVersion == "5.9.9", "obs: connected with the right password");

        // A Nuzka 3 source on port 3000 and one already pointing here, in the user's own screen.
        obs.AddSource("Scene", "Old draft", "http://localhost:3000/overlay?sfx=1");
        obs.AddSource("Scene", "My scoreboard", $"http://127.0.0.1:{port}/overlay-scoreboard", enabled: false);
        var old = await ObsActions.OldSourcesAsync(client);
        check(old.Count == 1 && old[0].Name == "Old draft", "obs: the port-3000 source is listed, the other is not");
        check(await ObsActions.ReplacePortAsync(client, old, 3000, port) == 1, "obs: one source replaced");
        check((string?)obs.Inputs["Old draft"]["url"] == $"http://localhost:{port}/overlay?sfx=1", "obs: its address now uses this port, query kept");
        check((await ObsActions.OldSourcesAsync(client)).Count == 0, "obs: nothing left on port 3000");

        // Add all: a Nuzka screen, every graphic once; a second run refreshes and adds nothing.
        var soundUrl = $"http://localhost:{port}/overlay?sfx=1";
        ObsGraphic[] graphics =
        [
            new(ObsActions.NamePrefix + "Overlay 1080p", soundUrl, 1920, 1080, true),
            new(ObsActions.NamePrefix + "Scoreboard", $"http://localhost:{port}/overlay-scoreboard", 1920, 1080, false)
        ];
        var first = await ObsActions.AddAllAsync(client, graphics, soundUrl);
        check(first == (2, 0) && obs.Scenes.Contains(ObsActions.SceneName), $"obs: add all made the screen and two graphics ({first})");
        var draft = obs.Inputs[ObsActions.NamePrefix + "Overlay 1080p"];
        check(draft["width"]!.GetValue<int>() == 1920 && draft["reroute_audio"]!.GetValue<bool>() && !draft["shutdown"]!.GetValue<bool>(),
            "obs: the sound graphic gets its size, Control audio via OBS on, Shutdown when not visible off");
        check(!obs.Inputs[ObsActions.NamePrefix + "Scoreboard"]["reroute_audio"]!.GetValue<bool>(), "obs: other graphics have no audio");
        check(obs.Items[ObsActions.SceneName].Count(i => i.Enabled) == 1, "obs: only the draft graphic starts visible");
        var second = await ObsActions.AddAllAsync(client, graphics, soundUrl);
        check(second == (0, 2) && obs.Items[ObsActions.SceneName].Count == 2, $"obs: a second add all makes no copies ({second})");

        // Sound: two sources show the draft graphic. Fix keeps sound on the first only and says whether it is on air.
        obs.Muted["Old draft"] = true;
        check(await ObsActions.SoundMutedAsync(client, port, "/overlay") == true, "obs: a muted sound graphic is seen as muting it");
        await ObsActions.UnmuteSoundAsync(client, port, "/overlay");
        check(await ObsActions.SoundMutedAsync(client, port, "/overlay") == false, "obs: unmuted");
        check(await ObsActions.SoundMutedAsync(client, port, "/overlay-1440") is null, "obs: no 1440p source: not known");
        var fix = await ObsActions.FixSoundAsync(client, port, "/overlay", soundUrl, $"http://localhost:{port}/overlay");
        check(fix.Fixed.Count == 1 && fix.InProgramScene, "obs: sound fixed on one source, and it is in the screen on air");
        var withSound = obs.Inputs.Values.Count(i => ((string?)i["url"])?.Contains("sfx=1") == true);
        check(withSound == 1, $"obs: exactly one source keeps ?sfx=1 ({withSound})");
        check(obs.Inputs[fix.Fixed[0]]["reroute_audio"]?.GetValue<bool>() == true, "obs: the fixed source controls audio via OBS");

        // Screens and graphic switches.
        check((await ObsActions.SceneNamesAsync(client)).SequenceEqual(["Scene", ObsActions.SceneName]), "obs: screens listed top first");
        await ObsActions.SwitchSceneAsync(client, ObsActions.SceneName);
        check(await ObsActions.ProgramSceneAsync(client) == ObsActions.SceneName, "obs: switched the screen on air");
        var items = await ObsActions.SceneItemsAsync(client, ObsActions.SceneName);
        var board = items.Single(i => i.Source.EndsWith("Scoreboard"));
        await ObsActions.ShowItemAsync(client, ObsActions.SceneName, board.Id, true);
        check((await ObsActions.SceneItemsAsync(client, ObsActions.SceneName)).Single(i => i.Id == board.Id).Enabled, "obs: graphic shown");

        // OBS says no: a readable error, and the connection stays up.
        try { await ObsActions.SwitchSceneAsync(client, "Missing"); check(false, "obs: switched to a missing screen"); }
        catch (ObsException e) { check(e.Code == "failed" && e.Message.Contains("no such scene"), "obs: OBS's own reason is passed on"); }
        check(client.IsConnected, "obs: still connected after a refusal");
    }
}
