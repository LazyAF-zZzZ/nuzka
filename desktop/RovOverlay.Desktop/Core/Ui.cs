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

    // Enter sends a text box's value at once. With the binding's default LostFocus trigger, Enter and leaving the
    // box are then the only moments it is sent: a score box must never send what is half typed.
    public static readonly DependencyProperty CommitOnEnterProperty = DependencyProperty.RegisterAttached(
        "CommitOnEnter", typeof(bool), typeof(Ui), new PropertyMetadata(false, (d, e) =>
        {
            if (d is not System.Windows.Controls.TextBox box) return;
            box.PreviewKeyDown -= CommitOnEnter;
            if ((bool)e.NewValue) box.PreviewKeyDown += CommitOnEnter;
        }));

    public static bool GetCommitOnEnter(DependencyObject element) => (bool)element.GetValue(CommitOnEnterProperty);
    public static void SetCommitOnEnter(DependencyObject element, bool value) => element.SetValue(CommitOnEnterProperty, value);

    private static void CommitOnEnter(object sender, System.Windows.Input.KeyEventArgs e)
    {
        if (e.Key == System.Windows.Input.Key.Enter)
            ((System.Windows.Controls.TextBox)sender).GetBindingExpression(System.Windows.Controls.TextBox.TextProperty)?.UpdateSource();
    }

    // True once the keyboard moves focus (Tab, arrows), false again on any mouse press. The focus ring reads it:
    // WPF gives keyboard focus on a click too, so IsKeyboardFocused alone left a white ring on whatever was clicked.
    public static readonly DependencyProperty KeyboardCuesProperty = DependencyProperty.RegisterAttached(
        "KeyboardCues", typeof(bool), typeof(Ui), new FrameworkPropertyMetadata(false, FrameworkPropertyMetadataOptions.Inherits));

    public static bool GetKeyboardCues(DependencyObject element) => (bool)element.GetValue(KeyboardCuesProperty);
    public static void SetKeyboardCues(DependencyObject element, bool value) => element.SetValue(KeyboardCuesProperty, value);

    // Every window, dialogs included; handledEventsToo so a control that eats the key still counts.
    public static void WatchKeyboardCues()
    {
        EventManager.RegisterClassHandler(typeof(Window), UIElement.PreviewKeyDownEvent, new System.Windows.Input.KeyEventHandler((s, e) =>
        {
            if (e.Key is System.Windows.Input.Key.Tab or System.Windows.Input.Key.Left or System.Windows.Input.Key.Right
                or System.Windows.Input.Key.Up or System.Windows.Input.Key.Down)
                SetKeyboardCues((Window)s, true);
        }), true);
        EventManager.RegisterClassHandler(typeof(Window), UIElement.PreviewMouseDownEvent,
            new System.Windows.Input.MouseButtonEventHandler((s, _) => SetKeyboardCues((Window)s, false)), true);
        // A dialog opened from the keyboard keeps showing where focus is: it starts with its owner's cue.
        EventManager.RegisterClassHandler(typeof(Window), FrameworkElement.LoadedEvent, new RoutedEventHandler((s, _) =>
        {
            if (s is Window { Owner: { } owner } dialog) SetKeyboardCues(dialog, GetKeyboardCues(owner));
        }));
    }
}
