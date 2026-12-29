namespace RovOverlay.Desktop.Services;

// Full SemVer order (semver.org §11), so a notice can reach one beta and not the next:
// 4.0.0-beta.2 < 4.0.0-beta.10 < 4.0.0-rc.1 < 4.0.0. Build metadata (+...) is ignored.
// "3.0.1" against "3.0.10" as text gets it wrong, so numbers are compared as numbers.
//
// Nuzka 3 (every 3.x build, for ever) drops everything after '-' instead, so a 3.x app reads
// minVersion "4.0.0-beta.1" as 4.0.0 and still hides the notice: the min/max rule in
// notices.json holds for both. Checked by desktop/RovOverlay.Desktop.Checks.
public static class Versions
{
    public static bool InRange(string version, string? min, string? max) =>
        (min is null || Compare(version, min) >= 0) && (max is null || Compare(version, max) <= 0);

    public static int Compare(string a, string b)
    {
        var (coreA, preA) = Split(a);
        var (coreB, preB) = Split(b);
        var left = Numbers(coreA);
        var right = Numbers(coreB);
        for (var i = 0; i < Math.Max(left.Length, right.Length); i++)
        {
            var l = i < left.Length ? left[i] : 0;
            var r = i < right.Length ? right[i] : 0;
            if (l != r) return l.CompareTo(r);
        }

        // A pre-release comes before its release.
        if (preA is null || preB is null) return preA is null ? (preB is null ? 0 : 1) : -1;

        var x = preA.Split('.');
        var y = preB.Split('.');
        for (var i = 0; i < Math.Min(x.Length, y.Length); i++)
        {
            var xNum = long.TryParse(x[i], out var xn);
            var yNum = long.TryParse(y[i], out var yn);
            var c = xNum && yNum ? xn.CompareTo(yn)
                : xNum ? -1
                : yNum ? 1
                : string.CompareOrdinal(x[i], y[i]);
            if (c != 0) return Math.Sign(c);
        }
        return x.Length.CompareTo(y.Length);
    }

    // The update channel a fresh install starts on: a beta build follows betas, or its testers never get the next one.
    public static string DefaultChannel(string version) => Split(version).Pre is null ? "stable" : "beta";

    private static (string Core, string? Pre) Split(string version)
    {
        var plus = version.IndexOf('+');
        if (plus >= 0) version = version[..plus];
        var dash = version.IndexOf('-');
        return dash < 0 ? (version, null) : (version[..dash], version[(dash + 1)..]);
    }

    private static int[] Numbers(string core) =>
        core.Split('.').Select(p => int.TryParse(p, out var n) ? n : 0).ToArray();
}
