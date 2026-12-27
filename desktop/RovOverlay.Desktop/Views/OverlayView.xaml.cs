using System.Windows;
using System.Windows.Controls;
using RovOverlay.Desktop.ViewModels;

namespace RovOverlay.Desktop.Views;

public partial class OverlayView : UserControl
{
    public OverlayView() => InitializeComponent();

    // The pictures are taken only while this screen is showing (OverlayViewModel.SetShown).
    private void OnLoaded(object sender, RoutedEventArgs e) => (DataContext as OverlayViewModel)?.SetShown(true);
    private void OnUnloaded(object sender, RoutedEventArgs e) => (DataContext as OverlayViewModel)?.SetShown(false);
}
