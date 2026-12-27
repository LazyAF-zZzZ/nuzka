using System.Windows.Controls;

namespace RovOverlay.Desktop.Views;

public partial class HomeDashboardView : UserControl
{
    public HomeDashboardView()
    {
        InitializeComponent();
        // Home is kept while other screens are open: read the setup steps again each time it is shown.
        IsVisibleChanged += (_, e) =>
        {
            if (e.NewValue is true && DataContext is ViewModels.HomeDashboardViewModel home) home.Refresh();
        };
    }
}
