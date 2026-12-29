using System.IO;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using RovOverlay.Desktop.Services;
using RovOverlay.Desktop.ViewModels;
using RovOverlay.Desktop.Views;

namespace RovOverlay.Desktop;

public partial class App : Application
{
    // Raise this when the licence text changes, so it is shown and agreed to again
    // instead of being assumed from an old agreement.
    private const int LicenceVersion = 1;

    private Mutex? _singleInstance;
    private AppServices? _services;
    private bool _quitting;

    // WPF animates at 60 fps unless told otherwise, which steps visibly on a 144-240 Hz monitor. A higher cap lets
    // each monitor run at its own rate (rendering still waits for the monitor). Static: before any Timeline is used.
    static App() =>
        System.Windows.Media.Animation.Timeline.DesiredFrameRateProperty.OverrideMetadata(
            typeof(System.Windows.Media.Animation.Timeline), new FrameworkPropertyMetadata { DefaultValue = 240 });

    protected override async void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        Core.Ui.WatchKeyboardCues();
        var args = StartupArgs.Parse(e.Args);

        // One operator app per machine: two would fight over the same backend and port.
        // Snapshot runs (a development aid, see StartupArgs) use their own name so they
        // can run beside an open app.
        // One per test port, so runs against different throwaway backends don't block each other or the real app.
        _singleInstance = new Mutex(true, TestRun.InstanceName(args.Port, args.SnapshotPath is not null), out var first);
        if (!first)
        {
            MessageBox.Show(Loc.T("App.AlreadyOpen"), "Nuzka 4", MessageBoxButton.OK, MessageBoxImage.Information);
            Shutdown();
            return;
        }

        // A bug in one screen must not close the app in the middle of a broadcast.
        //
        // But before the window exists there is nowhere to put a toast, and swallowing a
        // failure there leaves a running process with no window and no explanation. That
        // is exactly what 3.0.0 did on a first run: the app appeared not to start at all.
        // A startup failure is therefore written down, shown, and fatal.
        DispatcherUnhandledException += (_, ev) =>
        {
            ev.Handled = true;
            if (MainWindow is not null)
            {
                Toasts.Error(ev.Exception.Message);
                return;
            }
            ReportStartupFailure(ev.Exception);
        };


        // A test run keeps its settings (licence, mode, language) in a throwaway folder and never sees Nuzka 3's data.
        if (args.Port is { } port)
        {
            AppSettings.UseTestRoot(port);
            Nuzka3Import.Root = Path.Combine(AppSettings.Root, "no-nuzka3");
        }
        var settings = AppSettings.Load();
        Loc.Instance.Language = args.Language ?? settings.Language;
        Loc.Instance.Changed += () =>
        {
            settings.Language = Loc.Instance.Language;
            settings.Save();
        };

        // Easy or Pro before the window exists, so it opens in the right sizes. --mode is for this run only.
        UiMode.Apply(args.Mode ?? settings.EffectiveMode, args.TextSize ?? settings.TextSize);

        _services = new AppServices(settings, args.Port);
        if (args.Port is { } testPort) OverlayWeb.UserDataFolder = Path.Combine(Path.GetTempPath(), $"Nuzka4-WebView2-{testPort}");
        var shell = new ShellViewModel(_services, args.Page) { OpenOnStart = args.Open, ThenOnStart = args.Then };
        var window = new MainWindow { DataContext = shell };
        if (args.Size is { } size)
        {
            window.Width = size.Width;
            window.Height = size.Height;
        }
        MainWindow = window;
        // ✕ or Alt+F4 on air would stop the backend and blank every OBS graphic: ask first. Never when the app
        // itself quits (an update going in, a snapshot run, Windows logging off): Shutdown ignores a cancel anyway.
        window.Closing += (_, ev) =>
        {
            if (_quitting || _services.Updates.IsApplying || !shell.IsBroadcasting) return;
            ev.Cancel = !Dialogs.Confirm(Loc.T("App.CloseOnAirTitle"), [Loc.T("App.CloseOnAirBody")],
                Loc.T("App.CloseOnAirButton"), danger: true);
        };
        SessionEnding += (_, _) => _quitting = true;
        window.Show();

        // The licence, once, and only after the window exists.
        //
        // It used to be asked before anything opened, which looked right and was not:
        // OnStartup runs before Application.Run() pumps messages, and the dialog is
        // WindowStyle=None, ShowInTaskbar=False, CenterOwner with no owner yet. It never
        // appeared at all - 3.0.0 installed, started, and sat there with no window. Now
        // it opens over the window, owned by it, and the backend waits behind it.
        //
        // A snapshot run is a development aid with nobody at the keyboard, so it never asks.
        if (args.SnapshotPath is null && settings.AgreedLicence < LicenceVersion)
        {
            string[] keys = ["Licence.Free", "Licence.May", "Licence.MayNot", "Licence.Keep", "Licence.Assets"];
            var agreed = Dialogs.Agree(
                Loc.T("Licence.Title"), keys.Select(Loc.T), Loc.T("Licence.Agree"), Loc.T("Licence.Exit"));
            if (!agreed)
            {
                Shutdown();
                return;
            }
            settings.AgreedLicence = LicenceVersion;
            settings.Save();
        }

        // Nuzka 3 open too: Windows gives each hotkey to whichever app took it first, so ask before
        // this app registers its own. Never closed from here (a kill skips Nuzka 3's shutdown backup).
        if (args.SnapshotPath is null) Nuzka3Import.AskToCloseNuzka3("N3.OpenHotkeys");

        await shell.StartAsync();

        // The backend's start check found the data damaged or shrunk: offer to go back (B1).
        if (args.SnapshotPath is null) await DataSafety.CheckAtStartAsync(_services, () => shell.NavigateTo("Settings"));

        // First run next to Nuzka 3: offer to bring its events across (once).
        if (args.SnapshotPath is null && _services.Backend.Info is not null) await Nuzka3Import.OfferAtFirstRunAsync(_services, shell);

        if (args.SnapshotPath is not null)
        {
            await Task.Delay(args.SnapshotDelayMs);
            if (!await DataQol.SnapshotDialogAsync(_services, args.SnapshotPath)) SaveSnapshot(window, args.SnapshotPath);
            Shutdown();
        }
    }

    // Every Shutdown() in this class goes through here, so the on-air question above never blocks one.
    private new void Shutdown()
    {
        _quitting = true;
        base.Shutdown();
    }

    protected override void OnExit(ExitEventArgs e)
    {
        // Stop the backend we started. The socket loop is cancelled without waiting on it:
        // the process is ending, and waiting on the UI thread for work that posts back to
        // the UI thread is how shutdowns hang.
        if (_services is not null)
        {
            // A downloaded update is deliberately NOT installed here. It used to be, and the
            // user asked for that to stop: an update goes in only when the operator presses
            // "Update now" (see UpdateService.ApplyNow).
            _ = _services.Socket?.DisposeAsync().AsTask();
            // Applying an update: the new version's start copy is the backup before the update, but
            // the old one's shutdown backup and checkpoint must still finish, so it gets longer.
            if (_services.Updates.IsApplying) _services.Backend.ShutdownWait = TimeSpan.FromSeconds(20);
            _services.Backend.Dispose();
        }
        _singleInstance?.Dispose();
        base.OnExit(e);
    }

    // Something went wrong before there was a window to say so in. Write it where it can
    // be read afterwards, say so on screen, and stop: a process sitting there with no
    // window is the one failure nobody can report usefully.
    private void ReportStartupFailure(Exception error)
    {
        var path = Path.Combine(AppSettings.Root, "startup-error.log");
        try
        {
            Directory.CreateDirectory(AppSettings.Root);
            File.AppendAllText(path,
                $"{DateTime.Now:yyyy-MM-dd HH:mm:ss}  {error}{Environment.NewLine}{Environment.NewLine}");
        }
        catch
        {
            // Nowhere to write it. The message below is still worth showing.
        }

        // Deliberately not translated: Loc itself is one of the things that can fail this
        // early, and a crash handler must not depend on what may have crashed.
        MessageBox.Show(
            $"Nuzka could not start.\nเปิดโปรแกรมไม่สำเร็จ\n\n{error.Message}\n\n{path}",
            "Nuzka 4", MessageBoxButton.OK, MessageBoxImage.Error);
        Shutdown();
    }

    private static void SaveSnapshot(Window window, string path)
    {
        window.UpdateLayout();
        var content = (FrameworkElement)window.Content;
        var dpi = VisualTreeHelper.GetDpi(window);
        var bitmap = new RenderTargetBitmap(
            (int)Math.Ceiling(content.ActualWidth * dpi.DpiScaleX),
            (int)Math.Ceiling(content.ActualHeight * dpi.DpiScaleY),
            dpi.PixelsPerInchX, dpi.PixelsPerInchY, PixelFormats.Pbgra32);
        bitmap.Render(content);

        var encoder = new PngBitmapEncoder();
        encoder.Frames.Add(BitmapFrame.Create(bitmap));
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(path))!);
        using var file = File.Create(path);
        encoder.Save(file);
    }
}

// Command-line switches, all optional:
//   --page <Home|Event|Teams|Overlay|Live|Stats|Help|Support|Settings>
//                                              open on that screen (the 3.x names Control, Analytics,
//                                              Guide and Hotkeys still work)
//   --open <tournament:ID|team:ID>             then open that tournament or team on top
//   --then <bracket|drafts|stats>              and open that page of the tournament above it,
//                                              or a team's Statistics tab (stats)
//   --lang <th|en>                             language for this run only (not saved)
//   --mode <easy|pro>                          Easy or Pro for this run only (not saved)
//   --text-size <100|125|150>                  text size for this run only (not saved)
//   --snapshot <file.png>                      render the window to a PNG and exit
//   --snapshot-delay <ms>                      wait before the snapshot (default 2500)
//   --size <width>x<height>                    open at this size, to fit a whole screen in one snapshot
//   --port <n>                                 connect to a backend already running on port n
//                                              (a test one with throwaway data); never starts
//                                              one, and the port is not saved
// The snapshot switches exist so a screen can be checked without a person at the
// keyboard; the operator never needs them.
internal sealed record StartupArgs(string? Page, string? Open, string? Then, string? Language, string? SnapshotPath, int SnapshotDelayMs, System.Windows.Size? Size, int? Port = null, string? Mode = null, int? TextSize = null)
{
    public static StartupArgs Parse(string[] args)
    {
        string? Value(string name)
        {
            var i = Array.FindIndex(args, a => a.Equals(name, StringComparison.OrdinalIgnoreCase));
            return i >= 0 && i + 1 < args.Length ? args[i + 1] : null;
        }

        var delay = int.TryParse(Value("--snapshot-delay"), out var ms) ? Math.Clamp(ms, 0, 60_000) : 2500;
        var language = Value("--lang") is "th" or "en" ? Value("--lang") : null;
        System.Windows.Size? size = null;
        if (Value("--size")?.Split('x') is [var w, var h]
            && double.TryParse(w, out var width) && double.TryParse(h, out var height))
        {
            size = new System.Windows.Size(Math.Clamp(width, 800, 4000), Math.Clamp(height, 600, 4000));
        }

        int? port = int.TryParse(Value("--port"), out var p) && p is > 1023 and < 65536 ? p : null;
        var mode = Value("--mode") is "easy" or "pro" ? Value("--mode") : null;
        int? textSize = int.TryParse(Value("--text-size"), out var ts) ? UiMode.NormaliseTextSize(ts) : null;
        return new StartupArgs(Value("--page"), Value("--open"), Value("--then"), language, Value("--snapshot"), delay, size, port, mode, textSize);
    }
}
