using System.Text.Json;
using System.Text.Json.Nodes;
using RovOverlay.Desktop.Core;
using RovOverlay.Desktop.Models;

namespace RovOverlay.Desktop.Services;

// Everything a screen needs to talk to the backend, shared by all of them.
//
// Events are raised on the UI thread (the socket client posts to the context it was
// created on, and Connect runs on the UI thread), so view models can update
// bound collections directly.
public sealed class AppServices : IAsyncDisposable
{
    public AppServices(AppSettings settings, int? port = null)
    {
        Settings = settings;
        Backend = port is int p ? new BackendHost(p, attachOnly: true) : new BackendHost(settings.Port);
        Updates = new UpdateService(settings);
        Notices = new NoticeService(settings);
        // A --port test copy never connects to OBS by itself: that would be the operator's real OBS.
        Obs = new ObsService(this, autoConnect: port is null);
    }

    public ObsService Obs { get; }

    public AppSettings Settings { get; }
    public BackendHost Backend { get; }
    public UpdateService Updates { get; }
    public NoticeService Notices { get; }
    public ApiClient Api { get; private set; } = null!;
    public SocketIoClient? Socket { get; private set; }
    public JsonNode? LastState { get; private set; }

    public event Action<JsonNode>? StateUpdated;
    public event Action<DataChange>? DataChanged;
    public event Action<bool>? ConnectionChanged;

    // A system-wide key the server has acted on. Lives here rather than on the hotkey host
    // because screens are created before Connect() makes the host.
    public event Action<HotkeyFiredEventArgs>? HotkeyFired;

    public void Connect()
    {
        if (Socket is not null) return;

        Api = new ApiClient(Backend.BaseUri);
        var socket = new SocketIoClient(Backend.BaseUri);

        socket.On("stateUpdate", node =>
        {
            if (node is null) return;
            LastState = node;
            StateUpdated?.Invoke(node);
        });

        socket.On("dataChanged", node =>
        {
            DataChange? change = null;
            try { change = node?.Deserialize<DataChange>(ApiClient.Json); } catch { /* ignore a malformed push */ }
            if (change is not null) DataChanged?.Invoke(change);
        });

        // The draft graphics' own reports (S1, backend services/sound-pages.ts): sound on, twice, or none; and whether
        // any graphic is open inside OBS. Pushed to the data room on every change, read once more on every connect.
        socket.On("sfxStatus", node =>
        {
            SoundStatus? status = null;
            try { status = node?.Deserialize<SoundStatus>(ApiClient.Json); } catch { /* ignore a malformed push */ }
            if (status is not null) SetSoundStatus(status);
        });
        socket.On("soundsChanged", _ => SoundsChanged?.Invoke());

        socket.On("controlError", node => Toasts.Error(J.Str(node?["message"]) ?? "Control error"));

        // Sent on every connect and on every change: a key pasted or removed, one that
        // runs out while the app is open, or one the revoked list switches off.
        socket.On("supporter", node =>
        {
            SupporterStatus? status = null;
            try { status = node?.Deserialize<SupporterStatus>(ApiClient.Json); } catch { /* ignore a malformed push */ }
            if (status is null) return;
            Supporter = status;
            SupporterChanged?.Invoke(status);
            RemindAboutSupporter(status);
        });

        // The data room carries "something changed, re-read it" pushes. Rooms do not
        // survive a reconnect, so every connect joins again.
        socket.Connected += () =>
        {
            _ = socket.EmitAsync("data:join");
            // The overlay editor's font boxes list what is installed here (SystemFonts.cs).
            _ = SystemFonts.SendAsync(Api);
            _ = ReadSoundStatusAsync();
            ConnectionChanged?.Invoke(true);
        };
        socket.Disconnected += () => ConnectionChanged?.Invoke(false);

        Socket = socket;
        socket.Start();

        // System-wide hotkeys live for as long as the app does, not just while the
        // Hotkeys screen is open.
        Hotkeys = new GlobalHotkeyHost(Api);
        Hotkeys.Fired += e => HotkeyFired?.Invoke(e);
        Hotkeys.Start();

        // Neither of these needs the backend or the network to be there. They start here
        // so they start once, and only after the app is actually up rather than while it
        // is still working out whether it can run at all.
        Updates.Start();
        Notices.Start();
        _ = Obs.StartAsync();
    }

    public GlobalHotkeyHost? Hotkeys { get; private set; }

    // Null until the server has answered: the On air panel says "Not checked" rather than guess.
    public SoundStatus? SoundStatus { get; private set; }
    public event Action<SoundStatus>? SoundStatusChanged;
    // A sound file or a slot's mode changed (an upload, Remove, a mode, Reload): the Sound screen reads /api/sounds again.
    public event Action? SoundsChanged;

    private void SetSoundStatus(SoundStatus status)
    {
        SoundStatus = status;
        SoundStatusChanged?.Invoke(status);
    }

    public async Task ReadSoundStatusAsync()
    {
        try { SetSoundStatus(await Api.GetAsync<SoundStatus>("/api/sounds/status")); }
        catch (Exception) { /* not up yet: the next connect reads it */ }
    }

    // Null until the server has said; the Settings screen shows "waiting" rather than
    // guessing "no key".
    public SupporterStatus? Supporter { get; private set; }
    public event Action<SupporterStatus>? SupporterChanged;

    // A toast, at most once a day, when a key has a week or less left or has run out.
    // A toast and not a dialog: this can arrive mid-broadcast, and nothing about a key
    // is worth interrupting a match for. The date is kept so a restart does not repeat it.
    private void RemindAboutSupporter(SupporterStatus status)
    {
        var soon = status.Active && status.DaysLeft is <= 7;
        var ranOut = status.State == "expired";
        if (!soon && !ranOut) return;

        // Invariant: under th-TH, "yyyy" writes the Buddhist year (2569), not 2026.
        var today = DateTime.Now.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
        if (Settings.SupporterRemindedOn == today) return;
        Settings.SupporterRemindedOn = today;
        Settings.Save();

        var date = SupporterDates.Show(status.Expires);
        if (soon) Toasts.Info(Loc.F("Supporter.RemindSoon", status.DaysLeft, date));
        else Toasts.Error(Loc.F("Supporter.RemindExpired", date));
    }

    // After going back to a restore point every list is out of date: tell every screen to re-read.
    public void AnnounceEverythingChanged()
    {
        foreach (var topic in new[] { "teams", "tournaments", "roster", "matches", "games", "fonts" })
            DataChanged?.Invoke(new DataChange(topic, null, null));
    }

    public string Url(string route) => new Uri(Backend.BaseUri, route.TrimStart('/')).ToString();

    public async ValueTask DisposeAsync()
    {
        Hotkeys?.Dispose();
        Updates.Dispose();
        Notices.Dispose();
        if (Socket is not null) await Socket.DisposeAsync();
        Backend.Dispose();
    }
}
