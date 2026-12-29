using System.IO;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace RovOverlay.Desktop.Services;

// Desktop-app preferences, plus where v3 keeps the operator's data.
//
// The data lives under %APPDATA%\Nuzka4, deliberately apart from Nuzka 3's
// %APPDATA%\RovOverlayTool3 and v2's %APPDATA%\ROV Overlay Tool. Nuzka 4 never writes to
// either; bringing data across is an import the operator asks for, and it only reads.
//
// It is also apart from the install folder, because the updater replaces the install
// folder wholesale on every update.
public sealed class AppSettings
{
    // Nuzka 3 uses 3000; both apps can run at once.
    public const int DefaultPort = 3100;

    public string Language { get; set; } = "th";
    public int Port { get; set; } = DefaultPort;

    // "stable" or "beta". Test versions arrive earlier and break more often, so on a stable install they are
    // opt-in. With nothing saved (a fresh install) it follows the running build: a beta Setup starts on beta.
    // A saved value always wins, so a beta build's saved "beta" stays: those testers move to stable in
    // Settings (Pro) or with a stable Setup.
    public string UpdateChannel { get; set; } = Versions.DefaultChannel(Core.AppVersion.Text);

    // The Nuzka 3 import was offered once on the first run (yes or no), so it is not asked again.
    public bool Nuzka3ImportOffered { get; set; }

    // Moved in from Nuzka 3: the Easy/Pro mode starts on Pro for such an operator (EffectiveMode).
    public bool ImportedFromNuzka3 { get; set; }

    // "easy" or "pro", once the operator has chosen; null until then.
    public string? Mode { get; set; }

    // Easy for a new operator; Pro for one who moved in from Nuzka 3 and already knows the dense screens.
    [JsonIgnore]
    public string EffectiveMode => Mode ?? (ImportedFromNuzka3 ? UiMode.Pro : UiMode.Easy);

    // Text size in percent: 100, 125 or 150 (Settings).
    public int TextSize { get; set; } = 100;

    // Messages from the maker the operator has already read, so they stay gone.
    public List<string> DismissedNotices { get; set; } = new();

    // The version that last ran, so "What's new" shows once after an update (null: never recorded).
    public string? LastRunVersion { get; set; }

    // Which version of the licence has been agreed to. A number, not a flag, so a
    // changed licence can be shown again instead of being assumed.
    public int AgreedLicence { get; set; }

    // The day (yyyy-MM-dd) the supporter-key reminder was last shown, so it comes at
    // most once a day however often the app restarts.
    public string? SupporterRemindedOn { get; set; }

    // Which sections the operator folded away, by key, so a 128-team roster stays folded
    // the next time the page opens.
    // à¹à¸ªà¸”à¸‡à¸ªà¸µà¸—à¸µà¹ˆà¹ƒà¸Šà¹‰à¸£à¹ˆà¸§à¸¡à¸à¸±à¸™à¸‹à¹‰à¸³à¹ƒà¸™à¸—à¸¸à¸à¸«à¸™à¹‰à¸²à¸—à¸µà¹ˆà¹ƒà¸Šà¹‰à¸¡à¸±à¸™ à¸«à¸£à¸·à¸­à¹ƒà¸«à¹‰à¸­à¸¢à¸¹à¹ˆà¸—à¸µà¹ˆà¸«à¸™à¹‰à¸² "à¸—à¸¸à¸à¸«à¸™à¹‰à¸²" à¸—à¸µà¹ˆà¹€à¸”à¸µà¸¢à¸§
    // à¹€à¸›à¸´à¸”à¹„à¸§à¹‰à¹€à¸›à¹‡à¸™à¸„à¹ˆà¸²à¹€à¸£à¸´à¹ˆà¸¡à¸•à¹‰à¸™: à¸«à¸²à¹€à¸ˆà¸­à¸•à¸£à¸‡à¸—à¸µà¹ˆà¸¡à¸­à¸‡à¸«à¸²à¸ªà¸³à¸„à¸±à¸à¸à¸§à¹ˆà¸²à¸„à¸§à¸²à¸¡à¸ªà¸°à¸­à¸²à¸”à¸‚à¸­à¸‡à¸«à¸™à¹‰à¸²à¸ˆà¸­
    // à¹€à¸›à¹‡à¸™à¸„à¸§à¸²à¸¡à¸Šà¸­à¸šà¸‚à¸­à¸‡à¸„à¸™à¹ƒà¸Šà¹‰à¹€à¸„à¸£à¸·à¹ˆà¸­à¸‡à¸™à¸µà¹‰ à¹„à¸¡à¹ˆà¹ƒà¸Šà¹ˆà¸„à¹ˆà¸²à¸—à¸µà¹ˆà¸­à¸­à¸à¸­à¸²à¸à¸²à¸¨ à¸ˆà¸¶à¸‡à¸­à¸¢à¸¹à¹ˆà¸—à¸µà¹ˆà¸™à¸µà¹ˆ à¹„à¸¡à¹ˆà¹ƒà¸Šà¹ˆà¹ƒà¸™ state
    public bool ShowSharedColours { get; set; } = true;

    // à¸«à¸™à¹‰à¸²à¸—à¸µà¹ˆà¹€à¸¥à¸·à¸­à¸à¹„à¸§à¹‰à¸¥à¹ˆà¸²à¸ªà¸¸à¸”à¸šà¸™à¸ˆà¸­ Design à¸„à¸™à¸„à¸¸à¸¡à¸‡à¸²à¸™à¸ªà¹ˆà¸§à¸™à¹ƒà¸«à¸à¹ˆà¹à¸•à¹ˆà¸‡à¸à¸£à¸²à¸Ÿà¸´à¸à¹€à¸”à¸´à¸¡à¸‹à¹‰à¸³à¹†
    // à¹€à¸›à¸´à¸”à¹à¸­à¸žà¸¡à¸²à¹à¸¥à¹‰à¸§à¸­à¸¢à¸¹à¹ˆà¸—à¸µà¹ˆà¸«à¸™à¹‰à¸²à¹€à¸”à¸´à¸¡à¸ˆà¸¶à¸‡à¸•à¸£à¸‡à¸à¸±à¸šà¸—à¸µà¹ˆà¸•à¹‰à¸­à¸‡à¸à¸²à¸£à¸¡à¸²à¸à¸à¸§à¹ˆà¸²à¹€à¸£à¸´à¹ˆà¸¡à¸—à¸µà¹ˆ "à¸—à¸¸à¸à¸«à¸™à¹‰à¸²" à¸—à¸¸à¸à¸„à¸£à¸±à¹‰à¸‡

    // OBS (obs-websocket, P5). The password is never stored as text: ObsPasswordProtected is DPAPI-encrypted for this
    // Windows user (ObsService.Protect), so a copied settings.json does not carry it to another PC or account.
    public string ObsHost { get; set; } = "127.0.0.1";
    public int ObsPort { get; set; } = 4455;
    public string? ObsPasswordProtected { get; set; }
    // Set after the first connection that worked, so the app connects by itself at the next start.
    public bool ObsAutoConnect { get; set; }
    // The OBS screen to cut to when the Starting soon countdown reaches 0 (null: don't switch).
    public string? ObsCountdownScene { get; set; }

    public Dictionary<string, bool> Folds { get; set; } = new();

    public bool IsOpen(string key, bool fallback) => Folds.TryGetValue(key, out var open) ? open : fallback;

    public void SetOpen(string key, bool open)
    {
        Folds[key] = open;
        Save();
    }

    public static string Root { get; private set; } = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Nuzka4");

    // A --port run: its own throwaway folder (TestRun).
    public static void UseTestRoot(int port) => Root = TestRun.SettingsRoot(port);

    // For the in-app editor (P3): beside the install's "current" folder, which every update replaces.
    public static string WebView2Dir { get; } = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Nuzka4", "WebView2");

    public static string DataDir => Path.Combine(Root, "data");
    public static string MediaDir => Path.Combine(Root, "media");
    // The user's own sounds. Here and not in the backend's folder, which every update replaces (3.4.1).
    public static string SoundDir => Path.Combine(Root, "sounds");
    private static string FilePath => Path.Combine(Root, "settings.json");

    public static AppSettings Load()
    {
        AppSettings settings;
        try
        {
            settings = File.Exists(FilePath)
                ? JsonSerializer.Deserialize<AppSettings>(File.ReadAllText(FilePath)) ?? new AppSettings()
                : new AppSettings();
        }
        catch
        {
            // A damaged settings file costs the operator their language choice, nothing more.
            settings = new AppSettings();
        }

        if (settings.Language is not ("th" or "en")) settings.Language = "th";
        if (settings.Port is < 1024 or > 65535) settings.Port = DefaultPort;
        return settings;
    }

    public void Save()
    {
        try
        {
            Directory.CreateDirectory(Root);
            File.WriteAllText(FilePath, JsonSerializer.Serialize(this, new JsonSerializerOptions { WriteIndented = true }));
        }
        catch
        {
            // Not being able to remember a preference is not worth interrupting anyone for.
        }
    }
}
