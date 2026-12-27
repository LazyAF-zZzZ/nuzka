namespace RovOverlay.Desktop.Models;

// GET /api/sounds/status and the "sfxStatus" push (backend domain/sound-status.ts). State: none, on or double (only
// active OBS pages count; browser tabs and pages in a hidden scene never do). Verdict: no-page, cant-play, no-file,
// waiting-click or working, from the page's own report.
public sealed record SoundStatus(
    string State,
    List<string>? ObsPages,
    int BrowserTabs,
    int Inactive,
    bool GraphicsInObs,
    string Verdict,
    Dictionary<string, string>? Decoded);
