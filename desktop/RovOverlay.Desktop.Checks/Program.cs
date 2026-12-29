using System.Text.Json;
using RovOverlay.Desktop.Services;

// Notices: Nuzka 4's full-SemVer order, and the shared notices.json still read correctly by every 3.x build.
var failures = 0;
void Check(bool ok, string what)
{
    if (ok) return;
    failures++;
    Console.Error.WriteLine("FAIL " + what);
}

// --- Nuzka 4: full SemVer -----------------------------------------------------------
string[] ordered = ["3.4.1", "3.99.99", "4.0.0-alpha", "4.0.0-beta", "4.0.0-beta.1", "4.0.0-beta.2", "4.0.0-beta.10",
    "4.0.0-beta.10.1", "4.0.0-rc.1", "4.0.0", "4.0.1", "4.1.0", "10.0.0"];
for (var i = 0; i < ordered.Length; i++)
    for (var j = 0; j < ordered.Length; j++)
        Check(Math.Sign(Versions.Compare(ordered[i], ordered[j])) == Math.Sign(i.CompareTo(j)), $"{ordered[i]} vs {ordered[j]}");
Check(Versions.Compare("4.0.0+abc", "4.0.0") == 0, "build metadata ignored");
Check(Versions.Compare("4.0.0-beta.1+x", "4.0.0-beta.1") == 0, "build metadata ignored on a pre-release");
Check(Versions.InRange("4.0.0-beta.2", "4.0.0-beta.2", "4.0.0-beta.2"), "a notice for one beta reaches it");
Check(!Versions.InRange("4.0.0-beta.1", "4.0.0-beta.2", "4.0.0-beta.2"), "... and not the one before");
Check(!Versions.InRange("4.0.0-beta.3", "4.0.0-beta.2", "4.0.0-beta.2"), "... and not the one after");
Check(!Versions.InRange("4.0.0-beta.1", null, "3.99.99"), "3.x-only notice hidden from Nuzka 4");
Check(Versions.InRange("4.0.0-beta.1", "4.0.0-beta.1", null), "Nuzka 4 notice reaches the first beta");

// A fresh install follows its own build's channel (AppSettings.UpdateChannel's default).
Check(Versions.DefaultChannel("4.0.1-beta.1") == "beta", "a beta build starts on the beta channel");
Check(Versions.DefaultChannel("4.0.1-rc.1+abc") == "beta", "... an rc too, build metadata ignored");
Check(Versions.DefaultChannel("4.0.1") == "stable", "a stable build starts on stable");
Check(Versions.DefaultChannel("4.0.1+abc") == "stable", "... build metadata is not a pre-release");

// --- Nuzka 3: the parser every 3.x build has, frozen ------------------------------------
var json = new JsonSerializerOptions { PropertyNameCaseInsensitive = true };
string[] threeX = ["3.0.0", "3.0.9", "3.2.0", "3.3.1", "3.4.0", "3.4.1", "3.5.0", "3.99.99"];

var root = AppContext.BaseDirectory;
while (root is not null && !File.Exists(Path.Combine(root, "notices.json"))) root = Path.GetDirectoryName(root);
Check(root is not null, "notices.json found above " + AppContext.BaseDirectory);
var live = root is null ? "[]" : File.ReadAllText(Path.Combine(root, "notices.json"));

// The kind of notice B2 makes possible: one beta of Nuzka 4, beta channel only.
const string sample = """
[{ "id": "n4-beta-2", "level": "warning", "title": { "en": "x" }, "minVersion": "4.0.0-beta.2",
   "maxVersion": "4.0.0-beta.2", "channel": "beta", "expires": "2027-06-30T00:00:00Z" },
 { "id": "n4-all", "title": { "en": "x" }, "minVersion": "4.0.0-beta.1" },
 { "id": "n3-is-here", "title": { "en": "x" }, "maxVersion": "3.99.99" }]
""";

foreach (var (name, text) in new[] { ("notices.json", live), ("sample", sample) })
{
    List<NoticeDto3x>? feed = null;
    try { feed = JsonSerializer.Deserialize<List<NoticeDto3x>>(text, json); }
    catch (Exception e) { Check(false, $"{name}: 3.x cannot parse it: {e.Message}"); }
    if (feed is null) continue;
    foreach (var n in feed)
    {
        Check(!string.IsNullOrWhiteSpace(n.Id), $"{name}: a notice without an id");
        var shownTo3x = threeX.Any(v => Versions3x.InRange(v, n.MinVersion, n.MaxVersion));
        var shownTo4 = new[] { "4.0.0-beta.1", "4.0.0-beta.2", "4.0.0", "4.5.0" }
            .Any(v => Versions.InRange(v, n.MinVersion, n.MaxVersion));
        Check(!(shownTo3x && shownTo4), $"{name}: {n.Id} reaches both apps; give it maxVersion 3.99.99 or minVersion 4.0.0-beta.1");
    }
}

var parsed = JsonSerializer.Deserialize<List<NoticeDto3x>>(sample, json)!;
Check(!threeX.Any(v => Versions3x.InRange(v, parsed[0].MinVersion, parsed[0].MaxVersion)), "3.x hides a one-beta Nuzka 4 notice");
Check(!threeX.Any(v => Versions3x.InRange(v, parsed[1].MinVersion, parsed[1].MaxVersion)), "3.x hides minVersion 4.0.0-beta.1");
Check(threeX.All(v => Versions3x.InRange(v, parsed[2].MinVersion, parsed[2].MaxVersion)), "3.x shows maxVersion 3.99.99");

// --- Copy diagnostics: no Windows user name, no supporter key -----------------------------
const string profile = @"C:\Users\Somchai Jaidee";
var dirty = string.Join("\n",
    @"-- starting C:\Users\Somchai Jaidee\AppData\Local\Nuzka4\current\backend\runtime\node.exe server.js",
    "  c:/users/somchai jaidee/AppData/Roaming/Nuzka4/sounds",
    @"Could not load D:\Users\other.person\Desktop\state.json: bad",
    @"OneDrive at E:\OneDrive - Somchai Jaidee\backup",
    "! key RVS1-eyJ3IjoiU29tY2hhaSJ9.c2lnbmF0dXJlLWJ5dGVz pasted",
    "! split key RVS1-eyJ3Ijoi U29tY2hhaSJ9 .c2ln bmF0 end");
var clean = DiagnosticsText.Redact(dirty, profile, "Somchai Jaidee");
Check(!clean.Contains("Somchai", StringComparison.OrdinalIgnoreCase), "redact: the user name is gone: " + clean);
Check(!clean.Contains("other.person"), "redact: another X:\\Users\\<name> is gone too");
Check(clean.Contains(@"%USERPROFILE%\AppData\Local\Nuzka4\current"), "redact: the rest of the path stays readable");
Check(clean.Contains("%USERPROFILE%/AppData/Roaming/Nuzka4/sounds"), "redact: forward slashes, any case");
Check(!clean.Contains("eyJ3") && !clean.Contains("c2ln") && !clean.Contains("bmF0"), "redact: no part of a supporter key stays");
Check(clean.Contains("! key RVS1-(removed)\n") && clean.Contains("server.js"), "redact: the line a key is on keeps its start, the next line stays");
Check(DiagnosticsText.Redact("user Al opened it", @"C:\Users\Al", "Al") == "user Al opened it", "redact: a name under 3 letters is left in words");
var report = DiagnosticsText.Report(["App: Nuzka 4.0.0"], [@"-- starting C:\Users\Somchai Jaidee\x"], @"C:\Users\Somchai Jaidee\boom", profile, "Somchai Jaidee");
Check(report.Contains("App: Nuzka 4.0.0") && report.Contains("--- backend log") && report.Contains("--- startup-error.log"), "report: every part present");
Check(!report.Contains("Somchai"), "report: redacted as a whole");

// --- Rolling log: two files at most, newest lines last ------------------------------------
var dir = Path.Combine(Path.GetTempPath(), "nuzka-log-check-" + Guid.NewGuid().ToString("N"));
try
{
    var rolling = new RollingLog(Path.Combine(dir, "logs", "backend.log"), maxBytes: 400);
    for (var i = 0; i < 60; i++) rolling.Write($"line {i:D2} " + new string('x', 20));
    Check(File.Exists(rolling.Path) && File.Exists(rolling.OldPath), "log: rolled into backend.1.log");
    Check(Directory.GetFiles(Path.Combine(dir, "logs")).Length == 2, "log: never more than two files");
    Check(new FileInfo(rolling.OldPath).Length < 400 + 200, "log: a file stops growing near maxBytes");
    var tail = rolling.Tail(5);
    Check(tail.Count == 5 && tail[^1].Contains("line 59") && tail[0].Contains("line 55"), "log: tail is the newest lines, oldest first");
    Check(new RollingLog(Path.Combine(dir, "missing", "x.log")).Tail(10).Count == 0, "log: a missing file reads as empty");
}
finally
{
    try { Directory.Delete(dir, recursive: true); } catch { /* temp folder */ }
}

// --- Overlay studio (P3): an embedded view never loads a sound page ---------------------
Check(OverlayUrls.WithoutSound("http://x/overlay?sfx=1") == "http://x/overlay", "sfx alone");
Check(OverlayUrls.WithoutSound("http://x/overlay-scene?scene=brb&sfx=1") == "http://x/overlay-scene?scene=brb", "sfx last");
Check(OverlayUrls.WithoutSound("http://x/o?sfx=1&scene=a&SFX=true#top") == "http://x/o?scene=a#top", "every sfx, any case, hash kept");
Check(OverlayUrls.WithoutSound("http://x/overlay-team-card?side=red") == "http://x/overlay-team-card?side=red", "no sfx: unchanged");
Check(OverlayUrls.WithoutSound("http://x/result?sfxx=1") == "http://x/result?sfxx=1", "only the sfx key itself");
Check(OverlayUrls.WithSound("/overlay", null) == "/overlay?sfx=1", "sound graphic defaults to Draft 1080p");
Check(OverlayUrls.WithSound("/overlay-1440", "overlay") == "/overlay-1440", "only the chosen graphic carries sfx");
Check(OverlayUrls.WithSound("/overlay-1440", "overlay-1440") == "/overlay-1440?sfx=1", "1440p chosen");
Check(OverlayUrls.WithSound("/overlay-vs?x=1", "overlay") == "/overlay-vs?x=1", "other graphics never carry sfx");
Check(OverlayUrls.WithSound("/overlay?tournament=t1", "overlay") == "/overlay?tournament=t1&sfx=1", "sfx after a query");
Check(OverlayUrls.Editor("http://x/overlay?sfx=1", "th", "easy") == "http://x/overlay?edit=1&lang=th&mode=easy", "editor url");
Check(OverlayUrls.Editor("http://x/overlay-vs", "en", "pro") == "http://x/overlay-vs?edit=1&lang=en&mode=pro", "editor url, no query");
Check(!OverlayUrls.Editor("http://x/overlay?sfx=1&a=1", "en", "pro").Contains("sfx"), "the editor never carries sfx");

// --- OBS (P5): obs-websocket 5 against a fake OBS on a throwaway port, never the operator's real OBS -----------------
// The protocol's example password, salt and challenge ("Creating an authentication string"); the answer was worked out
// separately (Python hashlib) from the documented steps, since the docs give no computed answer for them.
Check(ObsClient.AuthAnswer("supersecretpassword", "lM1GncleQOaCu9lT1yeUZhFYnqhsLLP1G5lAGo3ixaI=", "+IxH4CnCiqpX1rM9scsNynZzbOe4KhDeYcTNS3PDaeY=")
      == "1Ct943GAT+6YQUUX47Ia/ncufilbe6+oD6lY+5kaCu4=", "obs: auth answer matches the protocol's example");
Check(ObsActions.MovePort("http://localhost:3000/overlay?sfx=1", 3000, 3100) == "http://localhost:3100/overlay?sfx=1", "obs: port 3000 moved");
Check(ObsActions.MovePort("http://127.0.0.1:3000/overlay-vs", 3000, 3100) == "http://127.0.0.1:3100/overlay-vs", "obs: 127.0.0.1 too");
Check(ObsActions.MovePort("http://example.com:3000/overlay", 3000, 3100) is null, "obs: another computer's page is left alone");
Check(ObsActions.MovePort("http://localhost:3100/overlay", 3000, 3100) is null, "obs: already on the new port");
Check(ObsActions.Route("http://localhost:3100/overlay-scene?scene=brb&sfx=1&v=3", 3100) == "/overlay-scene?scene=brb", "obs: route drops sfx and v");
Check(ObsActions.Route("http://localhost:3100/overlay/?sfx=1", 3100) == "/overlay", "obs: route, trailing slash");
Check(ObsActions.Route("http://localhost:3000/overlay", 3100) is null, "obs: route, other port");
await ObsChecks.RunAsync(Check);


// --- P6: Ctrl+K ranking ------------------------------------------------------------------
SearchHit Hit(string title) => new(title, "", () => { });
var ranked = SearchMatch.Rank([Hit("Night Owls"), Hit("Teams"), Hit("Owls Academy"), Hit("Home")], "owls").Select(h => h.Title).ToList();
Check(ranked.SequenceEqual(["Owls Academy", "Night Owls"]), "Ctrl+K: starts-with first, then contains, others dropped");
Check(SearchMatch.Rank([Hit("A"), Hit("B")], "  ").Count() == 2, "Ctrl+K: an empty box lists everything");

// --- P6: WCAG AA contrast of the theme's text and edge pairs (Theme/Theme.xaml) -------------------
// Text needs 4.5:1; focus rings, input edges and chart marks need 3:1 (WCAG 1.4.3 and 1.4.11).
var themePath = root is null ? null : Path.Combine(root, "desktop", "RovOverlay.Desktop", "Theme", "Theme.xaml");
Check(themePath is not null && File.Exists(themePath), "Theme.xaml found");
if (themePath is not null && File.Exists(themePath))
{
    var xaml = File.ReadAllText(themePath);
    var colours = new Dictionary<string, string>();
    foreach (System.Text.RegularExpressions.Match m in System.Text.RegularExpressions.Regex.Matches(xaml, "<Color x:Key=\"(\\w+)\">(#[0-9A-Fa-f]{6})</Color>"))
        colours[m.Groups[1].Value] = m.Groups[2].Value;
    foreach (System.Text.RegularExpressions.Match m in System.Text.RegularExpressions.Regex.Matches(xaml, "<SolidColorBrush x:Key=\"(\\w+)\" Color=\"(?:(#[0-9A-Fa-f]{6})|\\{StaticResource (\\w+)\\})\"/>"))
        colours[m.Groups[1].Value] = m.Groups[2].Success ? m.Groups[2].Value : colours.GetValueOrDefault(m.Groups[3].Value, "");
    double Lum(string hex)
    {
        double C(int i) { var c = Convert.ToInt32(hex.Substring(i, 2), 16) / 255.0; return c <= 0.03928 ? c / 12.92 : Math.Pow((c + 0.055) / 1.055, 2.4); }
        return 0.2126 * C(1) + 0.7152 * C(3) + 0.0722 * C(5);
    }
    double Ratio(string a, string b) { var (x, y) = (Lum(a), Lum(b)); return (Math.Max(x, y) + 0.05) / (Math.Min(x, y) + 0.05); }
    void Pair(string fg, string bg, double min)
    {
        if (!colours.TryGetValue(fg, out var f) || !colours.TryGetValue(bg, out var b) || f == "" || b == "") { Check(false, $"contrast: {fg} or {bg} missing"); return; }
        Check(Ratio(f, b) >= min, $"contrast {fg} on {bg}: {Ratio(f, b):0.00} < {min}");
    }
    string[] surfaces = ["BgBrush", "Surface0Brush", "Surface1Brush", "Surface2Brush", "Surface3Brush"];
    foreach (var bg in surfaces)
    {
        Pair("TextBrush", bg, 4.5);
        Pair("Muted2Brush", bg, 4.5);
        Pair("MutedBrush", bg, 4.5);
        Pair("TextBrush", bg, 3); // the focus ring
    }
    foreach (var bg in new[] { "BgBrush", "Surface0Brush", "Surface1Brush" })
    {
        Pair("AccentBrush", bg, 4.5);   // coral text: Put on air outline, links on hover
        Pair("BlueBrush", bg, 4.5);     // BLUE side labels
        Pair("RedBrush", bg, 4.5);      // RED side labels
        Pair("InputBorderBrush", bg, 3); // a field's only edge
        foreach (var chart in new[] { "ChartGreenBrush", "ChartMustardBrush", "ChartCoralBrush", "ChartNavyBrush" }) Pair(chart, bg, 3);
    }
    Pair("OnAccentBrush", "AccentBrush", 4.5);
    Pair("OnBlueBrush", "BlueBrush", 4.5);
    Pair("OnRedBrush", "RedBrush", 4.5);
    Pair("OnDangerBrush", "DangerBrush", 4.5);
    Pair("OnWarningBrush", "WarningBrush", 4.5);
    Pair("AccentSoftTextBrush", "AccentSoftBrush", 4.5);
    Pair("BlueSoftTextBrush", "BlueSoftBrush", 4.5);
    Pair("RedSoftTextBrush", "RedSoftBrush", 4.5);
    Pair("OkSoftTextBrush", "OkSoftBrush", 4.5);
    Pair("WarningSoftTextBrush", "WarningSoftBrush", 4.5);
    foreach (var chart in new[] { "ChartGreenBrush", "ChartMustardBrush", "ChartCoralBrush", "ChartNavyBrush" }) Pair("OnChartBrush", chart, 4.5);
    Pair("OkBrush", "Surface1Brush", 3); // the connected dot
}

// --- A --port test run keeps its own settings folder, and never blocks the real app ---------------------------
Check(TestRun.InstanceName(null, false) == "Nuzka4.Desktop", "the real app's mutex name is unchanged");
Check(TestRun.InstanceName(3920, false) != "Nuzka4.Desktop", "a --port window has its own mutex");
Check(TestRun.InstanceName(3920, false) != TestRun.InstanceName(3921, false), "... one per port");
Check(TestRun.InstanceName(3920, true) != TestRun.InstanceName(3920, false), "... apart from a snapshot on that port");
Check(TestRun.SettingsRoot(3920).StartsWith(Path.GetTempPath()) && !TestRun.SettingsRoot(3920).Contains(
    Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData)), "a --port run keeps settings in temp");
Check(TestRun.SettingsRoot(3920) != TestRun.SettingsRoot(3921), "... one folder per port");

// --- Score boxes: an empty or half-typed box is never sent (it used to go out as 0 and wipe later rounds) ---
Check(Scores.Parse("2") == 2 && Scores.Parse(" 0 ") == 0 && Scores.Parse("02") == 2 && Scores.Parse("99") == 99, "score: whole numbers read");
Check(Scores.Parse("") is null && Scores.Parse("  ") is null && Scores.Parse(null) is null, "score: an empty box is not 0");
Check(Scores.Parse("-1") is null && Scores.Parse("1.5") is null && Scores.Parse("x") is null && Scores.Parse("100") is null, "score: anything else is not sent");

Console.WriteLine(failures == 0 ? "checks: all passed" : $"checks: {failures} failed");
return failures == 0 ? 0 : 1;

// Copied unchanged from Services/Notices.cs on nuzka-3 (the same since 3.0.x). Never edit: these builds are
// installed and read this repo's notices.json for ever.
static class Versions3x
{
    public static bool InRange(string version, string? min, string? max) =>
        (min is null || Compare(version, min) >= 0) && (max is null || Compare(version, max) <= 0);

    public static int Compare(string a, string b)
    {
        var left = Parts(a);
        var right = Parts(b);
        for (var i = 0; i < Math.Max(left.Length, right.Length); i++)
        {
            var l = i < left.Length ? left[i] : 0;
            var r = i < right.Length ? right[i] : 0;
            if (l != r) return l.CompareTo(r);
        }
        return 0;
    }

    private static int[] Parts(string version)
    {
        var cut = version.AsSpan();
        var dash = cut.IndexOfAny('-', '+');
        if (dash >= 0) cut = cut[..dash];
        return cut.ToString()
            .Split('.')
            .Select(p => int.TryParse(p, out var n) ? n : 0)
            .ToArray();
    }
}

sealed class NoticeDto3x
{
    public string? Id { get; set; }
    public string? Level { get; set; }
    public NoticeTextDto3x? Title { get; set; }
    public NoticeTextDto3x? Body { get; set; }
    public string? Url { get; set; }
    public string? MinVersion { get; set; }
    public string? MaxVersion { get; set; }
    public DateTimeOffset? Expires { get; set; }
}

sealed class NoticeTextDto3x
{
    public string? Th { get; set; }
    public string? En { get; set; }
}
