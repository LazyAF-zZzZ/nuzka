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

    // The OBS address the app hands out: ?sfx=1 only on the one graphic chosen on the Sound screen (state.sfx.graphic,
    // "overlay" or "overlay-1440"), so two sources never play every sound twice. route is a path like /overlay-vs?x=1.
    public static string WithSound(string route, string? soundGraphic)
    {
        var q = route.IndexOf('?');
        var path = q < 0 ? route : route[..q];
        if (!path.Equals("/" + (string.IsNullOrEmpty(soundGraphic) ? "overlay" : soundGraphic), StringComparison.Ordinal)) return route;
        return route + (q < 0 ? "?" : "&") + "sfx=1";
    }

    // The editor: the same page with edit=1, the app's language and the app-wide Easy/Pro mode (P4 reads mode).
    public static string Editor(string url, string lang, string mode)
    {
        var page = WithoutSound(url);
        return page + (page.Contains('?') ? "&" : "?") + $"edit=1&lang={Uri.EscapeDataString(lang)}&mode={Uri.EscapeDataString(mode)}";
    }
}
