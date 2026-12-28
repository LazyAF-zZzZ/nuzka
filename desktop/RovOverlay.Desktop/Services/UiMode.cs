using System.Windows;

namespace RovOverlay.Desktop.Services;

// The app-wide Easy/Pro mode (docs/PLAN.md §1). Easy and Pro are two resource dictionaries holding the same keys
// (sizes, spacing, radii, type), swapped in Application.Resources; anything that reads them with DynamicResource
// follows at once. Colours are the same in both and stay in Theme.xaml.
public static class UiMode
{
    public const string Easy = "easy";
    public const string Pro = "pro";

    public static string Current { get; private set; } = Easy;
    public static bool IsPro => Current == Pro;
    public static event Action? Changed;

    // Text size in percent (Settings: 100, 125 or 150). It multiplies every type key of the mode's dictionary, so it
    // reaches whatever reads those keys with DynamicResource, in both modes.
    public static int TextSize { get; private set; } = 100;
    public static int NormaliseTextSize(int size) => size is 125 or 150 ? size : 100;

    public static string Normalise(string? mode) => mode == Pro ? Pro : Easy;

    public static void Apply(string? mode, int? textSize = null)
    {
        mode = Normalise(mode);
        var size = NormaliseTextSize(textSize ?? TextSize);
        var merged = Application.Current.Resources.MergedDictionaries;
        var next = new ResourceDictionary { Source = new Uri($"pack://application:,,,/Theme/{(mode == Pro ? "Pro" : "Easy")}.xaml") };
        if (size != 100)
        {
            foreach (var key in next.Keys.OfType<string>().Where(IsScaledKey).ToList())
                next[key] = (double)next[key] * size / 100.0;
        }
        var old = merged.FirstOrDefault(d => d.Source?.OriginalString is { } s && (s.EndsWith("Easy.xaml") || s.EndsWith("Pro.xaml")));
        if (old is null) merged.Add(next);
        else merged[merged.IndexOf(old)] = next;
        if (Current == mode && TextSize == size) return;
        Current = mode;
        TextSize = size;
        Changed?.Invoke();
    }

    // The type sizes (FontTitle ... FontDonut, badge letters, rail labels) and the rail's width, so its labels still fit.
    // Other boxes keep their size and wrap or scroll.
    public static bool IsScaledKey(string key) => key.StartsWith("Font") || key is "BadgeFont" or "RailLabelSize" or "RailWidth";
}
