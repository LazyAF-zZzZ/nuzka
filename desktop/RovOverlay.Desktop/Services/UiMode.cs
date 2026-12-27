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

    public static string Normalise(string? mode) => mode == Pro ? Pro : Easy;

    public static void Apply(string? mode)
    {
        mode = Normalise(mode);
        var merged = Application.Current.Resources.MergedDictionaries;
        var next = new ResourceDictionary { Source = new Uri($"pack://application:,,,/Theme/{(mode == Pro ? "Pro" : "Easy")}.xaml") };
        var old = merged.FirstOrDefault(d => d.Source?.OriginalString is { } s && (s.EndsWith("Easy.xaml") || s.EndsWith("Pro.xaml")));
        if (old is null) merged.Add(next);
        else merged[merged.IndexOf(old)] = next;
        if (Current == mode) return;
        Current = mode;
        Changed?.Invoke();
    }
}
