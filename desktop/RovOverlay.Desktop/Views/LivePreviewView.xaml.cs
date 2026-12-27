using System.Windows;
using System.Windows.Controls;
using RovOverlay.Desktop.Services;
using RovOverlay.Desktop.ViewModels;

namespace RovOverlay.Desktop.Views;

public partial class LivePreviewView : UserControl
{
    public LivePreviewView() => InitializeComponent();

    private string? Url => DataContext is ControlViewModel vm
        ? OverlayUrls.WithoutSound(vm.Services.Url(vm.Is1440 ? "/overlay-1440" : "/overlay"))
        : null;

    private async void OnLoaded(object sender, RoutedEventArgs e)
    {
        OnSizeChanged(this, null!);
        if (Url is not { } url) return;
        if (await OverlayWeb.AttachAsync(Web))
        {
            Web.ZoomFactor = Zoom;
            Web.CoreWebView2.Navigate(url);
            return;
        }
        Web.Visibility = Visibility.Collapsed;
        Fallback.Visibility = Visibility.Visible;
    }

    // 16:9 at the panel's width, and the page zoomed so its 1920 (or 2560) pixels fit.
    private double Zoom => ActualWidth > 0 && DataContext is ControlViewModel vm ? Math.Max(0.05, ActualWidth / (vm.Is1440 ? 2560 : 1920)) : 0.15;

    private void OnSizeChanged(object sender, SizeChangedEventArgs e)
    {
        if (ActualWidth <= 0) return;
        Frame.Height = ActualWidth * 9 / 16;
        if (Web.CoreWebView2 is not null) Web.ZoomFactor = Zoom;
    }

    // The view is rebuilt when Live shows again; a disposed browser can't be reused (as in OverlayEditorView).
    private void OnUnloaded(object sender, RoutedEventArgs e) => Web.Dispose();
}
