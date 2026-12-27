using System.ComponentModel;
using System.Windows;
using System.Windows.Controls;
using RovOverlay.Desktop.Core;
using RovOverlay.Desktop.Services;
using RovOverlay.Desktop.ViewModels;

namespace RovOverlay.Desktop.Views;

public partial class OverlayEditorView : UserControl
{
    private OverlayEditorViewModel? _vm;

    public OverlayEditorView() => InitializeComponent();

    private async void OnLoaded(object sender, RoutedEventArgs e)
    {
        _vm = DataContext as OverlayEditorViewModel;
        if (_vm is null) return;
        _vm.PropertyChanged += OnChanged;
        if (await OverlayWeb.AttachAsync(Web))
        {
            Web.CoreWebView2.Navigate(_vm.Url);
            return;
        }
        // No WebView2 runtime: the outside browser keeps working, exactly as in Nuzka 3
        Web.Visibility = Visibility.Collapsed;
        Fallback.Visibility = Visibility.Visible;
        Browser.Open(_vm.Url);
    }

    // Easy/Pro or the language changed: the page reads both from its address
    private void OnChanged(object? sender, PropertyChangedEventArgs e)
    {
        if (e.PropertyName == nameof(OverlayEditorViewModel.Url) && _vm is not null) Web.CoreWebView2?.Navigate(_vm.Url);
    }

    private void OnUnloaded(object sender, RoutedEventArgs e)
    {
        if (_vm is not null) _vm.PropertyChanged -= OnChanged;
        _vm = null;
        // the view is rebuilt when the page shows again; a disposed browser can't be reused
        Web.Dispose();
    }
}
