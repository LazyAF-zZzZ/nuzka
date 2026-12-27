namespace RovOverlay.Desktop.Services;

// Addresses of a graphic as the app itself opens it (the Overlay screen's pictures and the editor inside the app).
// No WPF here: RovOverlay.Desktop.Checks links this file and checks it.
public static class OverlayUrls
{
    // An embedded view never plays draft sounds and never counts as a sound page: only the one OBS source carrying
    // ?sfx=1 may (backend/CLAUDE.md, "Overlay sound is opt-in per source"). Every sfx parameter goes, whatever its value.
    public static string WithoutSound(string url)
    {
        var q = url.IndexOf('?');
        if (q < 0) return url;
        var hash = url.IndexOf('#', q);
        var query = hash < 0 ? url[(q + 1)..] : url[(q + 1)..hash];
        var kept = query.Split('&', StringSplitOptions.RemoveEmptyEntries)
            .Where(p => !p.Split('=')[0].Equals("sfx", StringComparison.OrdinalIgnoreCase));
        var rest = string.Join("&", kept);
        return url[..q] + (rest.Length > 0 ? "?" + rest : "") + (hash < 0 ? "" : url[hash..]);
    }

    // The editor: the same page with edit=1, the app's language and the app-wide Easy/Pro mode (P4 reads mode).
    public static string Editor(string url, string lang, string mode)
    {
        var page = WithoutSound(url);
        return page + (page.Contains('?') ? "&" : "?") + $"edit=1&lang={Uri.EscapeDataString(lang)}&mode={Uri.EscapeDataString(mode)}";
    }
}
