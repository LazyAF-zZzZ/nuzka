using System.Windows;

namespace RovOverlay.Desktop.Core;

// Attached properties the shared control templates read, so one Button template serves the 3.x screens (radius 3)
// and the Nuzka 4 shell (radius from the Easy/Pro tokens).
public static class Ui
{
    public static readonly DependencyProperty CornerRadiusProperty = DependencyProperty.RegisterAttached(
        "CornerRadius", typeof(CornerRadius), typeof(Ui), new FrameworkPropertyMetadata(new CornerRadius(3)));

    public static CornerRadius GetCornerRadius(DependencyObject element) => (CornerRadius)element.GetValue(CornerRadiusProperty);
    public static void SetCornerRadius(DependencyObject element, CornerRadius value) => element.SetValue(CornerRadiusProperty, value);
}
