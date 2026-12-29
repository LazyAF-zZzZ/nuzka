using System.Globalization;

namespace RovOverlay.Desktop.Services;

// A typed score: a whole number 0-99, or null for an empty or half-typed box, which is never sent.
// An empty box used to go out as 0, which cleared a finished series and wiped the later rounds.
public static class Scores
{
    public static int? Parse(string? text) =>
        int.TryParse(text?.Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out var n) && n <= 99 ? n : null;
}
