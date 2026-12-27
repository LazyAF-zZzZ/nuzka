using System.IO;
using System.Windows;
using System.Windows.Media.Imaging;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

namespace RovOverlay.Desktop.Services;

// WebView2 for the Overlay screen: the editor inside the app and the pictures of every graphic (P3).
//
// One environment for both, because WebView2 refuses a second one on the same user-data folder with other options.
// The folder is AppSettings.WebView2Dir, never the default beside the exe: that one sits inside Velopack's "current"
// folder, which every update replaces (the editor's own settings, such as snap, would be lost each update).
public static class OverlayWeb
{
    private static Task<CoreWebView2Environment?>? _environment;

    // AppSettings.WebView2Dir. A test run (--port, a throwaway backend) gets a temp folder instead (App.OnStartup),
    // so tests never write into a real install's folder.
    public static string UserDataFolder { get; set; } = AppSettings.WebView2Dir;

    // null when the WebView2 runtime is missing (some Windows 10 machines): the editor then opens in the browser.
    public static Task<CoreWebView2Environment?> EnvironmentAsync() => _environment ??= CreateAsync();

    private static async Task<CoreWebView2Environment?> CreateAsync()
    {
        try
        {
            Directory.CreateDirectory(UserDataFolder);
            // Off-screen pictures: Chromium stops painting a window it thinks is hidden, and the capture window is
            // off-screen on purpose. Muted: an embedded view must never be heard (no ?sfx=1 either, OverlayUrls).
            var options = new CoreWebView2EnvironmentOptions("--disable-features=CalculateNativeWinOcclusion --mute-audio");
            return await CoreWebView2Environment.CreateAsync(null, UserDataFolder, options);
        }
        catch (Exception)
        {
            // WebView2RuntimeNotFoundException, or a folder it can't use: the fallback is the outside browser
            return null;
        }
    }

    public static async Task<bool> AttachAsync(WebView2 view)
    {
        var env = await EnvironmentAsync();
        if (env is null) return false;
        try
        {
            await view.EnsureCoreWebView2Async(env);
            return true;
        }
        catch (Exception)
        {
            return false;
        }
    }
}

// Pictures of the graphics for the Overlay screen: one hidden browser off-screen that loads each graphic in turn and
// captures it (CapturePreviewAsync), not sixteen live browsers at once. Its window is owned by the main window, so it
// never shows in the taskbar or Alt+Tab, and it lives as long as the app.
public sealed class PreviewCapture
{
    // 960 x 540 device-independent pixels with the zoom set so the page lays out at the graphic's own size.
    private const double ViewWidth = 960, ViewHeight = 540;
    private readonly SemaphoreSlim _one = new(1, 1);
    private Window? _window;
    private WebView2? _view;
    private bool _failed;

    public static PreviewCapture Instance { get; } = new();

    // Waits after the page loads: entrance animations have timer fallbacks of about a second (overlay.js).
    public int SettleMs { get; set; } = 1600;

    public async Task<BitmapSource?> CaptureAsync(string url, int width, int height, CancellationToken ct)
    {
        await _one.WaitAsync(ct);
        try
        {
            if (!await EnsureAsync() || _view?.CoreWebView2 is not { } core) return null;
            _view.ZoomFactor = ViewWidth / width;
            _window!.Height = ViewWidth * height / width;
            var done = new TaskCompletionSource<bool>();
            void Completed(object? s, CoreWebView2NavigationCompletedEventArgs e) => done.TrySetResult(e.IsSuccess);
            core.NavigationCompleted += Completed;
            try
            {
                core.Navigate(OverlayUrls.WithoutSound(url));
                var finished = await Task.WhenAny(done.Task, Task.Delay(10_000, ct));
                if (finished != done.Task || !done.Task.Result) return null;
            }
            finally { core.NavigationCompleted -= Completed; }
            await Task.Delay(SettleMs, ct);

            using var png = new MemoryStream();
            await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, png);
            png.Position = 0;
            var image = new BitmapImage();
            image.BeginInit();
            image.CacheOption = BitmapCacheOption.OnLoad;
            image.DecodePixelWidth = 640;
            image.StreamSource = png;
            image.EndInit();
            image.Freeze();
            return image;
        }
        catch (OperationCanceledException) { throw; }
        catch (Exception)
        {
            // one page failing to load or capture leaves its card without a picture, never the whole screen
            return null;
        }
        finally { _one.Release(); }
    }

    private async Task<bool> EnsureAsync()
    {
        if (_view?.CoreWebView2 is not null) return true;
        if (_failed) return false;
        _view = new WebView2 { DefaultBackgroundColor = System.Drawing.Color.FromArgb(255, 0x24, 0x1D, 0x1A) };
        _window = new Window
        {
            WindowStyle = WindowStyle.None,
            ResizeMode = ResizeMode.NoResize,
            ShowInTaskbar = false,
            ShowActivated = false,
            Focusable = false,
            Width = ViewWidth,
            Height = ViewHeight,
            Left = SystemParameters.VirtualScreenLeft - ViewWidth - 400,
            Top = SystemParameters.VirtualScreenTop,
            Owner = Application.Current.MainWindow,
            Title = "Nuzka previews",
            Content = _view
        };
        _window.Show();
        if (await OverlayWeb.AttachAsync(_view)) return true;
        _failed = true;
        _window.Close();
        _window = null;
        _view = null;
        return false;
    }
}
