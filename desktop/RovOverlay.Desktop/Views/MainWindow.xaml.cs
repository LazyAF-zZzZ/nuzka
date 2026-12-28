using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using RovOverlay.Desktop.ViewModels;

namespace RovOverlay.Desktop.Views;

public partial class MainWindow : Window
{
    public MainWindow()
    {
        InitializeComponent();
        StateChanged += (_, _) => MaxButton.Content = WindowState == WindowState.Maximized ? "\uE923" : "\uE922";
        PreviewKeyDown += OnPreviewKeyDown;
        PreviewMouseDown += OnPreviewMouseDown;
        DataContextChanged += (_, _) =>
        {
            // Ctrl+K: the box takes the keyboard as soon as the search opens.
            if (DataContext is ShellViewModel shell)
                shell.Search.PropertyChanged += (_, e) =>
                {
                    if (e.PropertyName == nameof(SearchViewModel.IsOpen) && shell.Search.IsOpen)
                        Dispatcher.BeginInvoke(() => SearchBox.Focus(), System.Windows.Threading.DispatcherPriority.Input);
                };
        };
    }

    // Esc goes back a page, as in v2, except while typing: there Esc belongs to the field
    // (and a dropdown that is open closes itself first).
    private void OnPreviewKeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key != Key.Escape || Keyboard.FocusedElement is TextBox) return;
        if (Keyboard.FocusedElement is ComboBox { IsDropDownOpen: true }) return;
        if (DataContext is ShellViewModel { CanGoBack: true } shell)
        {
            shell.Back();
            e.Handled = true;
        }
    }

    // The mouse's own back button does the same.
    private void OnPreviewMouseDown(object sender, MouseButtonEventArgs e)
    {
        if (e.ChangedButton != MouseButton.XButton1) return;
        if (DataContext is ShellViewModel { CanGoBack: true } shell)
        {
            shell.Back();
            e.Handled = true;
        }
    }

    // Hold the new screen hidden at the fade's first frame, and run the fade only after the screen has been laid out
    // and drawn: started at once, building a big screen (a grid of 78 teams) ate most of the 140ms and it jumped.
    // Hidden with plain values, not a paused storyboard: a storyboard paused before its first tick still drew the new
    // screen at full opacity for one frame (Home, Overlay), then blanked it and faded in.
    private void PageHost_TargetUpdated(object? sender, System.Windows.Data.DataTransferEventArgs e)
    {
        if (!ReferenceEquals(e.TargetObject, PageHost)) return;
        var fade = (System.Windows.Media.Animation.Storyboard)PageHost.Resources["PageIn"];
        fade.Remove(PageHost);
        PageHost.Opacity = 0;
        ((System.Windows.Media.TranslateTransform)PageHost.RenderTransform).Y = 10;
        Dispatcher.BeginInvoke(() => fade.Begin(PageHost, true), System.Windows.Threading.DispatcherPriority.Background);
    }

    private void Minimize_Click(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;

    private void Maximize_Click(object sender, RoutedEventArgs e) =>
        WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized;

    private void Close_Click(object sender, RoutedEventArgs e) => Close();
}
