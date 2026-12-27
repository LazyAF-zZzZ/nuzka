using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace RovOverlay.Desktop.Services;

// B3: teams from a spreadsheet, a tournament sent to another PC, and heroes the operator adds.
// The rules live in the backend (server/domain/team-import.ts, store/tournament-file.ts,
// domain/heroes.ts); this side asks, shows the backend's plan, and sends files and pictures.
public static class DataQol
{
    // ---- Teams from a spreadsheet ---------------------------------------------------------

    public sealed record ImportNote(int Row, string Team, string Kind, string? From, string? To, List<string>? Dropped);
    public sealed record PlannedTeam(int Row, string Name, string Tag);
    public sealed record ImportPlan(string Encoding, List<PlannedTeam> Teams, List<ImportNote> Notes);
    private sealed record ImportDone(int Added);

    public static string NoteText(ImportNote n) => n.Kind switch
    {
        "nameCut" => Loc.F("Sheet.NameCut", n.Row, n.To),
        "tagCut" => Loc.F("Sheet.TagCut", n.Row, n.Team, n.To),
        "playerCut" => Loc.F("Sheet.PlayerCut", n.Row, n.Team, n.From, n.To),
        "playersDropped" => Loc.F("Sheet.PlayersDropped", n.Row, n.Team, string.Join(", ", n.Dropped ?? [])),
        "noName" => Loc.F("Sheet.NoName", n.Row),
        "duplicate" => Loc.F("Sheet.Duplicate", n.Row, n.Team),
        "exists" => Loc.F("Sheet.Exists", n.Row, n.Team),
        "tooMany" => Loc.F("Sheet.TooMany", n.From),
        _ => $"{n.Row}: {n.Kind}"
    };

    // The import window: paste (or open a CSV), the backend's plan appears as you go, then Import.
    public static void ImportTeams(AppServices services) => BuildImportTeams(services, null).ShowDialog();

    private static Window BuildImportTeams(AppServices services, string? paste)
    {
        var box = new TextBox
        {
            AcceptsReturn = true, AcceptsTab = true, TextWrapping = TextWrapping.NoWrap, Height = 150,
            VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Auto,
            FontFamily = new FontFamily("Consolas, Segoe UI"), Tag = Loc.T("Sheet.PasteHere")
        };
        var openFile = new Button { Content = Loc.T("Sheet.OpenCsv") };
        var source = Muted("");
        var summary = new TextBlock { FontWeight = FontWeights.SemiBold, Margin = new Thickness(0, 12, 0, 4), TextWrapping = TextWrapping.Wrap };
        var notes = new StackPanel();
        var import = new Button { Content = Loc.T("Sheet.Import"), IsEnabled = false, MinWidth = 120 };

        string? fileBase64 = null;
        ImportPlan? plan = null;
        var timer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(350) };

        object Body() => fileBase64 is not null ? new { file = fileBase64 } : new { text = box.Text };

        async Task PreviewAsync()
        {
            timer.Stop();
            plan = null;
            import.IsEnabled = false;
            notes.Children.Clear();
            if (fileBase64 is null && box.Text.Trim().Length == 0) { summary.Text = ""; return; }
            try
            {
                plan = await services.Api.PostAsync<ImportPlan>("/api/team-import/preview", Body());
            }
            catch (Exception error)
            {
                summary.Text = error.Message;
                return;
            }
            summary.Text = plan.Teams.Count == 0 ? Loc.T("Sheet.Nothing")
                : plan.Teams.Count == 1 ? Loc.T("Sheet.WillAddOne") : Loc.F("Sheet.WillAdd", plan.Teams.Count);
            if (plan.Notes.Count == 0 && plan.Teams.Count > 0) notes.Children.Add(Muted(Loc.T("Sheet.NoCuts")));
            foreach (var note in plan.Notes) notes.Children.Add(Muted("• " + NoteText(note)));
            import.Content = plan.Teams.Count > 0 ? Loc.F("Sheet.ImportN", plan.Teams.Count) : Loc.T("Sheet.Import");
            import.IsEnabled = plan.Teams.Count > 0;
        }

        timer.Tick += async (_, _) => await PreviewAsync();
        box.TextChanged += (_, _) =>
        {
            if (fileBase64 is not null && box.Text.Length > 0) { fileBase64 = null; source.Text = ""; }
            import.IsEnabled = false;
            timer.Stop();
            timer.Start();
        };
        openFile.Click += async (_, _) =>
        {
            var path = Dialogs.PickOpen($"{Loc.T("Sheet.CsvFiles")} (*.csv;*.txt;*.tsv)|*.csv;*.txt;*.tsv");
            if (path is null) return;
            box.Text = "";
            fileBase64 = Convert.ToBase64String(await File.ReadAllBytesAsync(path));
            await PreviewAsync();
            source.Text = Loc.F("Sheet.FromFile", Path.GetFileName(path), plan?.Encoding ?? "?");
        };

        var window = Frame(Loc.T("Sheet.Title"), 620,
            Muted(Loc.T("Sheet.Hint")),
            Spaced(box, 8),
            Spaced(Row(openFile, Spaced(source, 0, 10)), 8),
            summary,
            new ScrollViewer { Content = notes, MaxHeight = 200, VerticalScrollBarVisibility = ScrollBarVisibility.Auto },
            Buttons(out var cancel, import));
        cancel.Click += (_, _) => window.DialogResult = false;
        import.Click += async (_, _) =>
        {
            import.IsEnabled = false;
            try
            {
                var done = await services.Api.PostAsync<ImportDone>("/api/team-import", Body());
                Toasts.Info(done.Added == 1 ? Loc.T("Sheet.AddedOne") : Loc.F("Sheet.Added", done.Added));
                window.DialogResult = true;
            }
            catch (Exception error)
            {
                Toasts.Error(error.Message);
                import.IsEnabled = true;
            }
        };
        if (paste is not null) window.Loaded += (_, _) => box.Text = paste;
        return window;
    }

    // ---- The tournament-only file ---------------------------------------------------------

    private sealed record SameId(string Id, string Name);
    private sealed record FilePreview(string Name, int Teams, int TeamsHere, int Matches, int Games, SameId? SameId);
    private sealed record ImportReport(string TournamentId, int TeamsAdded, int TeamsUpdated, int Matches, int Games);
    private sealed record ImportReply(ImportReport Report);

    public static async Task SendTournamentAsync(AppServices services, string id, string title)
    {
        var safe = string.Concat(title.Select(c => Path.GetInvalidFileNameChars().Contains(c) ? '_' : c)).Trim();
        var path = Dialogs.PickSave($"{(safe.Length > 0 ? safe : "tournament")}.nuzka-tournament.json",
            $"{Loc.T("TourFile.Files")} (*.json)|*.json");
        if (path is null) return;
        try
        {
            var text = await services.Api.GetTextAsync($"/api/tournaments/{Uri.EscapeDataString(id)}/file");
            await File.WriteAllTextAsync(path, text);
            Toasts.Info(Loc.F("TourFile.Saved", Path.GetFileName(path)));
        }
        catch (Exception error)
        {
            Toasts.Error(error.Message);
        }
    }

    public static async Task ImportTournamentAsync(AppServices services)
    {
        var path = Dialogs.PickOpen($"{Loc.T("TourFile.Files")} (*.json)|*.json");
        if (path is null) return;
        try
        {
            var text = await File.ReadAllTextAsync(path);
            try { using var _ = JsonDocument.Parse(text); }
            catch (JsonException) { Toasts.Error(Loc.T("TourFile.NotJson")); return; }
            var body = "{\"file\":" + text + "}";
            var preview = await services.Api.PostJsonTextAsync<FilePreview>("/api/tournament-file/preview", body);

            var lines = new List<string> { Loc.F("TourFile.Holds", preview.Teams, preview.Matches, preview.Games) };
            if (preview.TeamsHere > 0) lines.Add(Loc.F("TourFile.TeamsHere", preview.TeamsHere));
            string? mode;
            if (preview.SameId is { } here)
            {
                lines.Add(Loc.F("TourFile.ReplaceHint", here.Name));
                lines.Add(Loc.T("TourFile.AddHint"));
                var choice = Ask(Loc.F("TourFile.Title", preview.Name), lines, Loc.F("TourFile.Replace", here.Name), Loc.T("TourFile.AddNew"));
                mode = choice switch { 0 => "replace", 1 => "add", _ => null };
            }
            else
            {
                mode = Ask(Loc.F("TourFile.Title", preview.Name), lines, Loc.T("TourFile.Add")) == 0 ? "add" : null;
            }
            if (mode is null) return;

            var send = "{\"file\":" + text + ",\"mode\":\"" + mode + "\""
                + (mode == "replace" ? ",\"targetId\":" + JsonSerializer.Serialize(preview.SameId!.Id) : "") + "}";
            var report = (await services.Api.PostJsonTextAsync<ImportReply>("/api/tournament-file/import", send)).Report;
            Toasts.Info(Loc.F(mode == "replace" ? "TourFile.Replaced" : "TourFile.Added", preview.Name, report.TeamsAdded, report.TeamsUpdated, report.Matches));
        }
        catch (Exception error)
        {
            Toasts.Error(error.Message);
        }
    }

    // ---- Heroes the operator adds ---------------------------------------------------------

    private sealed record UserHeroesReply(List<string>? Heroes);

    public static async Task<List<string>> UserHeroesAsync(AppServices services) =>
        (await services.Api.GetAsync<UserHeroesReply>("/api/user-heroes")).Heroes ?? [];

    // Built-in heroes: a tall 240x390 picture for the overlay and a 100x100 face for icons.
    // From the operator's one picture: the tall one filled and centred, the icon its top square.
    public static (byte[] Full, byte[] Icon) HeroPictures(BitmapSource picture)
    {
        var full = Render(picture, 240, 390, 0.5);
        return (Png(full), Png(Render(full, 100, 100, 0)));
    }

    private static BitmapSource Render(BitmapSource source, int width, int height, double verticalBias)
    {
        var scale = Math.Max((double)width / source.PixelWidth, (double)height / source.PixelHeight);
        double w = source.PixelWidth * scale, h = source.PixelHeight * scale;
        var visual = new DrawingVisual();
        using (var dc = visual.RenderOpen())
        {
            RenderOptions.SetBitmapScalingMode(visual, BitmapScalingMode.HighQuality);
            dc.DrawImage(source, new Rect((width - w) / 2, (height - h) * verticalBias, w, h));
        }
        var target = new RenderTargetBitmap(width, height, 96, 96, PixelFormats.Pbgra32);
        target.Render(visual);
        target.Freeze();
        return target;
    }

    private static byte[] Png(BitmapSource bitmap)
    {
        var encoder = new PngBitmapEncoder();
        encoder.Frames.Add(BitmapFrame.Create(bitmap));
        using var stream = new MemoryStream();
        encoder.Save(stream);
        return stream.ToArray();
    }

    public static void AddHero(AppServices services) => BuildAddHero(services, out _).ShowDialog();

    private static Window BuildAddHero(AppServices services, out Action<BitmapSource, string> load)
    {
        var name = new TextBox { MaxLength = 24, Tag = Loc.T("Hero.NamePlaceholder") };
        var choose = new Button { Content = Loc.T("Hero.Choose") };
        var full = new Image { Width = 72, Height = 117, Stretch = Stretch.Uniform };
        var icon = new Image { Width = 40, Height = 40, Stretch = Stretch.Uniform, VerticalAlignment = VerticalAlignment.Top, Margin = new Thickness(10, 0, 0, 0) };
        var add = new Button { Content = Loc.T("Hero.Add"), IsEnabled = false, MinWidth = 110 };
        (byte[] Full, byte[] Icon)? pictures = null;

        void Ready() => add.IsEnabled = pictures is not null && name.Text.Trim().Length > 0;
        void Load(BitmapSource picture, string suggested)
        {
            var made = HeroPictures(picture);
            pictures = made;
            full.Source = Decode(made.Full);
            icon.Source = Decode(made.Icon);
            if (name.Text.Trim().Length == 0) name.Text = suggested;
            Ready();
        }
        load = Load;
        name.TextChanged += (_, _) => Ready();
        choose.Click += (_, _) =>
        {
            var path = Dialogs.PickImage();
            if (path is null) return;
            try
            {
                var picture = new BitmapImage();
                picture.BeginInit();
                picture.CacheOption = BitmapCacheOption.OnLoad;
                picture.UriSource = new Uri(path);
                picture.EndInit();
                picture.Freeze();
                Load(picture, Path.GetFileNameWithoutExtension(path));
            }
            catch (Exception)
            {
                Toasts.Error(Loc.T("Hero.BadPicture"));
            }
        };

        var window = Frame(Loc.T("Hero.Title"), 480,
            Muted(Loc.T("Hero.Hint")),
            Spaced(Muted(Loc.T("Hero.Name")), 12), Spaced(name, 4),
            Spaced(Row(choose), 10),
            Spaced(Row(full, icon), 10),
            Buttons(out var cancel, add));
        cancel.Click += (_, _) => window.DialogResult = false;
        add.Click += async (_, _) =>
        {
            if (pictures is not { } p) return;
            add.IsEnabled = false;
            try
            {
                await services.Api.PostAsync<JsonElement>("/api/user-heroes",
                    new { name = name.Text, full = Convert.ToBase64String(p.Full), icon = Convert.ToBase64String(p.Icon) });
                Toasts.Info(Loc.F("Hero.Added", name.Text.Trim().ToLowerInvariant()));
                window.DialogResult = true;
            }
            catch (Exception error)
            {
                Toasts.Error(error.Message);
                add.IsEnabled = true;
            }
        };
        return window;
    }

    public static async Task RemoveHeroAsync(AppServices services, string hero)
    {
        if (!Dialogs.Confirm(Loc.F("Hero.RemoveTitle", hero), [Loc.T("Hero.RemoveBody")], Loc.T("Common.Remove"), danger: true)) return;
        try
        {
            await services.Api.DeleteAsync<JsonElement>($"/api/user-heroes/{Uri.EscapeDataString(hero)}");
        }
        catch (Exception error)
        {
            Toasts.Error(error.Message);
        }
    }

    private static BitmapImage Decode(byte[] png)
    {
        var image = new BitmapImage();
        image.BeginInit();
        image.CacheOption = BitmapCacheOption.OnLoad;
        image.StreamSource = new MemoryStream(png);
        image.EndInit();
        image.Freeze();
        return image;
    }

    // ---- A plain window in the app's dialog look (ConfirmDialog's frame, built in code) ----

    // Returns the index of the button pressed, or -1 for Cancel, Esc or closing.
    public static int Ask(string title, IEnumerable<string> lines, params string[] answers)
    {
        var window = BuildAsk(title, lines, answers, out var picked);
        window.ShowDialog();
        return picked();
    }

    private static Window BuildAsk(string title, IEnumerable<string> lines, string[] answers, out Func<int> result)
    {
        var buttons = answers.Select((label, i) => new Button
        {
            Content = label, MinWidth = 110, Margin = new Thickness(8, 0, 0, 0),
            Style = (Style)Application.Current.FindResource(i == 0 ? "PrimaryButton" : typeof(Button))
        }).ToArray();
        var window = Frame(title, 520, [.. lines.Select(l => Spaced(Muted(l), 0, 0, 7)), Buttons(out var cancel, buttons)]);
        var picked = -1;
        cancel.Click += (_, _) => window.DialogResult = false;
        for (var i = 0; i < buttons.Length; i++)
        {
            var index = i;
            buttons[i].Click += (_, _) => { picked = index; window.DialogResult = true; };
        }
        if (buttons.Length > 0) buttons[0].IsDefault = true;
        result = () => picked;
        return window;
    }

    // ---- Snapshots (development aid, like --snapshot itself) -----------------------------
    //
    // --dialog <sheet|hero|tournament> with --snapshot renders that window instead of the main
    // one, filled with sample data, against the --port test backend. Returns false without it.
    public static async Task<bool> SnapshotDialogAsync(AppServices services, string path)
    {
        var args = Environment.GetCommandLineArgs();
        var at = Array.IndexOf(args, "--dialog");
        var which = at >= 0 && at + 1 < args.Length ? args[at + 1] : null;
        Window? window = which switch
        {
            "sheet" => BuildImportTeams(services,
                "Team\tTag\tPlayer 1\tPlayer 2\tPlayer 3\tPlayer 4\tPlayer 5\n"
                + "Bangkok Tigers\tBKT\tKai\tMint\tPloy\tJay\tNon\n"
                + "ทีมเสือดำแห่งภาคตะวันออกเฉียงเหนือ\tNE\tก\tข\tค\tง\tจ\n"
                + "Chiang Mai Storm\tCMSTORM\tA\tB\tC\tD\tE\tSub\n"
                + "\tXX\tnobody\n"
                + "bangkok tigers\tBKT2\tdup\n"),
            "tournament" => BuildAsk(Loc.F("TourFile.Title", "Spring Cup"),
                [Loc.F("TourFile.Holds", 16, 15, 21), Loc.F("TourFile.TeamsHere", 16), Loc.F("TourFile.ReplaceHint", "Spring Cup"), Loc.T("TourFile.AddHint")],
                [Loc.F("TourFile.Replace", "Spring Cup"), Loc.T("TourFile.AddNew")], out _),
            "hero" => BuildAddHero(services, out var load) is var w && await LoadSample(services, load) ? w : null,
            _ => null
        };
        if (window is null) return false;
        window.Show();
        await Task.Delay(1500);
        window.UpdateLayout();
        var content = (FrameworkElement)window.Content;
        var dpi = VisualTreeHelper.GetDpi(window);
        // The card's margin (room for its shadow) is part of what it draws.
        double width = content.ActualWidth + content.Margin.Left + content.Margin.Right, height = content.ActualHeight + content.Margin.Top + content.Margin.Bottom;
        var bitmap = new RenderTargetBitmap((int)Math.Ceiling(width * dpi.DpiScaleX), (int)Math.Ceiling(height * dpi.DpiScaleY),
            dpi.PixelsPerInchX, dpi.PixelsPerInchY, PixelFormats.Pbgra32);
        bitmap.Render(content);
        var encoder = new PngBitmapEncoder();
        encoder.Frames.Add(BitmapFrame.Create(bitmap));
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(path))!);
        using (var file = File.Create(path)) encoder.Save(file);
        window.Close();
        return true;
    }

    private static async Task<bool> LoadSample(AppServices services, Action<BitmapSource, string> load)
    {
        using var http = new System.Net.Http.HttpClient();
        load(Decode(await http.GetByteArrayAsync(services.Url("/images/heroes/airi.png"))), "new hero");
        return true;
    }

    public static Window Frame(string title, double width, params UIElement[] content)
    {
        var stack = new StackPanel();
        stack.Children.Add(new TextBlock { Text = title, FontSize = 15, FontWeight = FontWeights.SemiBold, TextWrapping = TextWrapping.Wrap, Margin = new Thickness(0, 0, 0, 10) });
        foreach (var element in content) stack.Children.Add(element);
        var card = new Border
        {
            Margin = new Thickness(18), Padding = new Thickness(22, 20, 22, 18), CornerRadius = new CornerRadius(8),
            BorderThickness = new Thickness(1), Child = stack,
            Background = (Brush)Application.Current.FindResource("Surface2Brush"),
            BorderBrush = (Brush)Application.Current.FindResource("BorderStrongBrush"),
            Effect = new System.Windows.Media.Effects.DropShadowEffect { BlurRadius = 24, ShadowDepth = 6, Opacity = 0.6, Color = Colors.Black }
        };
        var window = new Window
        {
            WindowStyle = WindowStyle.None, AllowsTransparency = true, Background = Brushes.Transparent,
            ResizeMode = ResizeMode.NoResize, SizeToContent = SizeToContent.Height, Width = width,
            WindowStartupLocation = WindowStartupLocation.CenterOwner, ShowInTaskbar = false,
            FontFamily = new FontFamily("Segoe UI"), FontSize = 12.5, UseLayoutRounding = true,
            Foreground = (Brush)Application.Current.FindResource("TextBrush"),
            Owner = Application.Current.MainWindow, Content = card
        };
        TextOptions.SetTextFormattingMode(window, TextFormattingMode.Display);
        card.MouseLeftButtonDown += (_, e) => { if (e.ButtonState == MouseButtonState.Pressed) window.DragMove(); };
        return window;
    }

    private static TextBlock Muted(string text) => new()
    {
        Text = text, TextWrapping = TextWrapping.Wrap, LineHeight = 19,
        Foreground = (Brush)Application.Current.FindResource("Muted2Brush")
    };

    private static T Spaced<T>(T element, double top, double left = 0, double bottom = 0) where T : FrameworkElement
    {
        element.Margin = new Thickness(left, top, 0, bottom);
        return element;
    }

    private static StackPanel Row(params UIElement[] children)
    {
        var row = new StackPanel { Orientation = Orientation.Horizontal };
        foreach (var child in children) row.Children.Add(child);
        return row;
    }

    private static StackPanel Buttons(out Button cancel, params Button[] actions)
    {
        cancel = new Button { Content = Loc.T("Common.Cancel"), MinWidth = 90, IsCancel = true };
        var row = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new Thickness(0, 16, 0, 0) };
        row.Children.Add(cancel);
        foreach (var action in actions)
        {
            if (action.Style is null) action.Style = (Style)Application.Current.FindResource("PrimaryButton");
            action.Margin = new Thickness(8, 0, 0, 0);
            row.Children.Add(action);
        }
        return row;
    }
}
