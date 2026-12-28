namespace RovOverlay.Desktop.Services;

// One line of the Ctrl+K list (P6): what it is called, what kind of thing it is, and what Enter does.
public sealed record SearchHit(string Title, string Kind, Action Go);

// Ctrl+K's ranking, apart from WPF so RovOverlay.Desktop.Checks can run it: names that start with the words typed
// come first, then names that only contain them, each group in the order given.
public static class SearchMatch
{
    public static IEnumerable<SearchHit> Rank(IEnumerable<SearchHit> all, string query)
    {
        var q = query.Trim();
        if (q.Length == 0) return all;
        return all.Where(h => h.Title.Contains(q, StringComparison.CurrentCultureIgnoreCase))
            .OrderBy(h => h.Title.StartsWith(q, StringComparison.CurrentCultureIgnoreCase) ? 0 : 1);
    }
}
