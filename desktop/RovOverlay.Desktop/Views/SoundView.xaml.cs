using System.Windows;
using System.Windows.Controls;
using RovOverlay.Desktop.ViewModels;

namespace RovOverlay.Desktop.Views;

public partial class SoundView : UserControl
{
    public SoundView() => InitializeComponent();

    // A file dropped on a slot goes to the backend's upload route, which checks it (SoundSlotItem.Drop).
    private void OnDrop(object sender, DragEventArgs e)
    {
        if ((sender as FrameworkElement)?.DataContext is not SoundSlotItem slot) return;
        if (e.Data.GetData(DataFormats.FileDrop) is string[] { Length: > 0 } files) slot.Drop(files[0]);
        e.Handled = true;
    }

    private void OnDragOver(object sender, DragEventArgs e)
    {
        e.Effects = e.Data.GetDataPresent(DataFormats.FileDrop) ? DragDropEffects.Copy : DragDropEffects.None;
        e.Handled = true;
    }
}
