using System.Collections.ObjectModel;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Windows.Input;
using RovOverlay.Desktop.Core;
using RovOverlay.Desktop.Models;
using RovOverlay.Desktop.Services;

namespace RovOverlay.Desktop.ViewModels;

public sealed class ObsSourceRow : ObservableObject
{
    // The one OBS source list (v2's obs-sources.js is gone); backend tournament-api.test.ts reads it and
    // checks every path is served. The per-tournament ones take ?tournament=<id> when copied from a tournament's own page.
    private static readonly (string Name, string Path, string? Size, bool PerTournament)[] Sources =
    [
        ("Draft 1080p", "/overlay", "1920 × 1080", false),
        ("Draft 1440p", "/overlay-1440", "2560 × 1440", false),
        ("Result", "/result", null, false),
        ("Previous picks & bans", "/overlay-prev", null, false),
        ("Standings", "/overlay-standings", null, true),
        ("Head to head", "/overlay-matchup", null, false),
        ("Team picks & bans", "/overlay-team-drafts", null, false),
        // One card per side. It follows whichever team is on that side now, so when the
        // teams swap after a game the two cards swap with them.
        ("Team card, blue side", "/overlay-team-card?side=blue", null, false),
        ("Team card, red side", "/overlay-team-card?side=red", null, false),
        // Break scenes with the animated background, driven from the Scenes card in the Control
        // Panel. Each is its own source so a scene collection can cut between them.
        ("Starting soon", "/overlay-scene?scene=starting", null, false),
        ("Be right back", "/overlay-scene?scene=brb", null, false),
        ("Ending", "/overlay-scene?scene=ending", null, false),
        ("VS screen", "/overlay-vs", null, false),
        ("Lower third", "/overlay-lower-third", null, false),
        ("Scoreboard", "/overlay-scoreboard", null, false),
        ("Team list", "/overlay-teams", null, true),
        ("Stats board", "/overlay-analytics", null, true)
    ];

    private readonly string? _size;
    private readonly AppServices _services;
    private readonly string _route;
    private string _soundGraphic = "overlay";

    private ObsSourceRow(AppServices services, string name, string route, string? size)
    {
        Name = name;
        _size = size;
        _services = services;
        _route = route;
        CopyCommand = new RelayCommand(() => Clip.Copy(Url));
        OpenCommand = new RelayCommand(() => Browser.Open(Url));
        // All design lives in the editor on the overlay page itself since 2026-09-30 (the
        // Design screen is gone). The route never carries ?sfx=1 (Url adds it): the editor must not play draft sounds.
        var page = route;
        EditCommand = new RelayCommand(() => Browser.Open(services.Url(
            page + (page.Contains('?') ? "&" : "?") + "edit=1&lang=" + Loc.Instance.Language)));
        Loc.Instance.Changed += () => OnPropertyChanged(nameof(SizeText));
    }

    public static IReadOnlyList<ObsSourceRow> Create(AppServices services) =>
        Sources.Select(s => new ObsSourceRow(services, s.Name, s.Path, s.Size)).ToList();

    public static IReadOnlyList<ObsSourceRow> CreateForTournament(AppServices services, string tournamentId) =>
        Sources.Where(s => s.PerTournament)
            .Select(s => new ObsSourceRow(services, s.Name, $"{s.Path}?tournament={Uri.EscapeDataString(tournamentId)}", s.Size))
            .ToList();

    public string Name { get; }
    public string Route => _route;
    public string Url => _services.Url(OverlayUrls.WithSound(_route, _soundGraphic));

    // Sound is opt-in per URL: only the source carrying ?sfx=1 plays, or the 1080p and the 1440p overlay would echo
    // each other. Which one carries it is chosen on the Sound screen (state.sfx.graphic); the shell passes it on.
    public bool HasSfx => Url.Contains("sfx=1", StringComparison.Ordinal);

    public void SetSoundGraphic(string graphic)
    {
        if (graphic == _soundGraphic) return;
        _soundGraphic = graphic;
        OnPropertyChanged(nameof(Url));
        OnPropertyChanged(nameof(HasSfx));
    }
    public string SizeText => _size ?? Loc.T("Obs.SameSize");
    public ICommand CopyCommand { get; }
    public ICommand OpenCommand { get; }
    public ICommand EditCommand { get; }
}

public sealed class SettingsViewModel : ObservableObject
{
    private readonly AppServices _services;
    private string _logText = "";

    public SettingsViewModel(AppServices services, ShellViewModel shell)
    {
        _services = services;
        Shell = shell;
        Supporter = new SupporterPanel(services);
        OpenSupportCommand = new RelayCommand(() => shell.NavigateTo("Support"));
        RefreshAutoBackupsCommand = new AsyncRelayCommand(LoadAutoBackupsAsync);
        OpenBackupFolderCommand = new RelayCommand(() => { if (_backupFolder.Length > 0) Browser.OpenFolder(_backupFolder); },
            () => _backupFolder.Length > 0);
        // The server writes a backup a minute after data changes, so the list is read again
        // a little after that, and whenever the connection comes back.
        _services.DataChanged += c =>
        {
            if (c.Topic is "teams" or "tournaments" or "roster" or "matches" or "games" or "fonts") _backupsLater.Run(() => _ = SafeLoadAutoBackupsAsync());
        };
        _services.ConnectionChanged += up => { if (up) _ = SafeLoadAutoBackupsAsync(); };
        _ = SafeLoadAutoBackupsAsync();
        RefreshLogCommand = new RelayCommand(RefreshLog);
        SaveBackupCommand = new AsyncRelayCommand(SaveBackupAsync);
        RestoreCommand = new AsyncRelayCommand(RestoreAsync);
        CheckUpdateCommand = new AsyncRelayCommand(() => Updates.CheckAsync(manual: true));
        ImportNuzka3Command = new AsyncRelayCommand(() => Nuzka3Import.RunAsync(services, shell, null));
        ImportNuzka3FolderCommand = new AsyncRelayCommand(() => Nuzka3Import.ChooseFolderAsync(services, shell));
        UndoNuzka3Command = new AsyncRelayCommand(() => Nuzka3Import.UndoAsync(services));
        AddHeroCommand = new RelayCommand(() => DataQol.AddHero(services));
        _services.DataChanged += c => { if (c.Topic == "heroes") _ = LoadUserHeroesAsync(); };
        _services.ConnectionChanged += up => { if (up) _ = LoadUserHeroesAsync(); };
        _ = LoadUserHeroesAsync();
        Loc.Instance.Changed += () =>
        {
            OnPropertyChanged(nameof(Language));
            OnPropertyChanged(nameof(ModeText));
        };
        RefreshLog();
    }

    // The app-wide Easy/Pro setting lives on the shell; Settings shows the same switch as the rail.
    public ShellViewModel Shell { get; }

    public ICommand ImportNuzka3Command { get; }

    // ---- Heroes the operator added (B3, Services/DataQol.cs) ---------------------------------

    public ObservableCollection<UserHeroRow> UserHeroes { get; } = new();
    public ICommand AddHeroCommand { get; }
    public bool HasUserHeroes => UserHeroes.Count > 0;

    private async Task LoadUserHeroesAsync()
    {
        try
        {
            var names = await DataQol.UserHeroesAsync(_services);
            UserHeroes.Clear();
            foreach (var name in names) UserHeroes.Add(new UserHeroRow(_services, name));
            OnPropertyChanged(nameof(HasUserHeroes));
        }
        catch
        {
            // Not connected yet: ConnectionChanged reads it again.
        }
    }
    public ICommand ImportNuzka3FolderCommand { get; }
    public ICommand UndoNuzka3Command { get; }

    // ---- Backup timeline (B1: backend/server/services/data-safety.ts) -----------
    //
    // Every point Nuzka can go back to, newest first: automatic backups and raw copies of the
    // database file. One button, Go back, in every mode, so anyone can undo a disaster; an
    // automatic backup also offers Add missing, the merge that never deletes anything.

    private const int Shown = 8;
    private readonly Debouncer _backupsLater = new(70_000);
    private string _backupFolder = "";
    private int _moreBackups;

    public ObservableCollection<RestorePointRow> AutoBackups { get; } = new();
    public ICommand RefreshAutoBackupsCommand { get; }
    public ICommand OpenBackupFolderCommand { get; }
    public bool HasAutoBackups => AutoBackups.Count > 0;
    public string MoreBackupsText => _moreBackups > 0 ? Loc.F("AutoBackup.More", _moreBackups) : "";

    private async Task SafeLoadAutoBackupsAsync()
    {
        try { await LoadAutoBackupsAsync(); } catch { /* the server may still be starting; the next change retries */ }
    }

    private async Task LoadAutoBackupsAsync()
    {
        if (_services.Api is null) return;
        var folder = await _services.Api.GetAsync<AutoBackupList>("/api/backup/auto");
        var points = (await _services.Api.GetAsync<RestorePointList>("/api/backup/points")).Points;
        _backupFolder = folder.Folder ?? "";
        AutoBackups.Clear();
        foreach (var p in points.Take(Shown)) AutoBackups.Add(new RestorePointRow(p, GoBackAsync, AddMissingAsync));
        _moreBackups = Math.Max(0, points.Count - Shown);
        OnPropertyChanged(nameof(HasAutoBackups));
        OnPropertyChanged(nameof(MoreBackupsText));
        CommandManager.InvalidateRequerySuggested();
    }

    private async Task GoBackAsync(RestorePoint point)
    {
        if (await DataSafety.GoBackAsync(_services, point)) await SafeLoadAutoBackupsAsync();
    }

    private async Task AddMissingAsync(RestorePoint point)
    {
        string[] body =
        [
            Loc.F("AutoBackup.RestoreBody", DataSafety.When(point.At), point.Teams ?? 0, point.Tournaments ?? 0),
            Loc.T("Backup.MergeRule"),
            Loc.T("AutoBackup.Undo")
        ];
        if (!Dialogs.Confirm(Loc.T("AutoBackup.RestoreTitle"), body, Loc.T("Backup.Restore"))) return;
        var reply = await _services.Api.PostAsync<RestoreReply>($"/api/backup/auto/{Uri.EscapeDataString(point.Id)}/restore", null);
        Toasts.Info(Loc.F("Backup.Restored", reply.Report.TeamsAdded, reply.Report.TournamentsAdded));
        await LoadAutoBackupsAsync();
    }

    // ---- Supporter (docs/PLAN.md §10) --------------------------------------

    // Status, key box and remove: shared with the Support screen, which is where
    // "Become a supporter" goes.
    public SupporterPanel Supporter { get; }
    public ICommand OpenSupportCommand { get; }

    public string Language
    {
        get => Loc.Instance.Language;
        set => Loc.Instance.Language = value;
    }

    public string ServerUrl => _services.Backend.BaseUri.ToString().TrimEnd('/');
    public string ModeText => Loc.T(_services.Backend.Attached ? "Settings.ModeAttached" : "Settings.ModeOwned");
    public string NodePath => _services.Backend.NodePath ?? "—";
    public string BackendDir => _services.Backend.BackendDir ?? "—";
    public string Version => AppVersion.Text;

    public string LogText { get => _logText; private set => Set(ref _logText, value); }

    public ICommand RefreshLogCommand { get; }
    public ICommand SaveBackupCommand { get; }
    public ICommand RestoreCommand { get; }
    public ICommand CheckUpdateCommand { get; }

    // ---- Updates ----------------------------------------------------------

    public UpdateService Updates => _services.Updates;

    // Saved as it is chosen: the next check reads it, so there is nothing to apply.
    public string UpdateChannel
    {
        get => _services.Settings.UpdateChannel;
        set
        {
            if (_services.Settings.UpdateChannel == value) return;
            _services.Settings.UpdateChannel = value;
            _services.Settings.Save();
            OnPropertyChanged();
        }
    }

    private void RefreshLog() => LogText = string.Join(Environment.NewLine, _services.Backend.RecentLog());

    // Everything on this machine as one JSON file: teams, logos, tournaments, brackets,
    // every recorded draft. Same file format as v2, so a v2 backup restores here.
    private async Task SaveBackupAsync()
    {
        var path = Dialogs.PickSave($"rov-overlay-backup-{DateTime.Now:yyyy-MM-dd}.json", $"{Loc.T("Dialog.Json")} (*.json)|*.json");
        if (path is null) return;

        var text = await _services.Api.GetTextAsync("/api/backup");
        await File.WriteAllTextAsync(path, text, new UTF8Encoding(false));
        Toasts.Info(Loc.F("Backup.Saved", Path.GetFileName(path)));
    }

    // Always a merge: what is already here stays, duplicates are skipped. The server's
    // preview says what the file holds before anything is written.
    private async Task RestoreAsync()
    {
        var path = Dialogs.PickOpen($"{Loc.T("Dialog.Json")} (*.json)|*.json");
        if (path is null) return;

        string text;
        try
        {
            text = await File.ReadAllTextAsync(path);
            using var _ = JsonDocument.Parse(text);
        }
        catch
        {
            Toasts.Error(Loc.T("Backup.NotJson"));
            return;
        }

        var preview = await _services.Api.PostJsonTextAsync<BackupPreview>("/api/backup/preview", text);
        var s = preview.Summary;
        var made = string.IsNullOrEmpty(s.ExportedAt) ? "?" : s.ExportedAt[..Math.Min(10, s.ExportedAt.Length)];
        var body = new List<string>
        {
            Loc.F("Backup.WillAdd", s.Teams, s.Tournaments),
            Loc.F("Backup.Contents", s.Matches, s.Drafts, s.Logos, made)
        };
        if (s.Fonts > 0) body.Add(Loc.F("Backup.Fonts", s.Fonts));
        if (s.FontsLeftOut > 0) body.Add(Loc.F("Backup.FontsLeftOut", s.FontsLeftOut));
        if (s.DraftThemes > 0) body.Add(Loc.F("Backup.DraftThemes", s.DraftThemes));
        if (s.DraftThemesLeftOut > 0) body.Add(Loc.F("Backup.DraftThemesLeftOut", s.DraftThemesLeftOut));
        if (s.LogosLeftOut + s.SkinsLeftOut > 0) body.Add(Loc.F("Backup.PicturesLeftOut", s.LogosLeftOut, s.SkinsLeftOut));
        if (preview.AlreadyHere.Teams > 0 || preview.AlreadyHere.Tournaments > 0)
            body.Add(Loc.F("Backup.AlreadyHere", preview.AlreadyHere.Teams, preview.AlreadyHere.Tournaments));
        body.Add(Loc.T("Backup.MergeRule"));

        if (!Dialogs.Confirm(Loc.T("Backup.RestoreTitle"), body, Loc.T("Backup.Restore"))) return;

        var reply = await _services.Api.PostJsonTextAsync<RestoreReply>("/api/backup/restore", "{\"file\":" + text + ",\"mode\":\"merge\"}");
        Toasts.Info(Loc.F("Backup.Restored", reply.Report.TeamsAdded, reply.Report.TournamentsAdded));
    }
}

// One restore point in the Settings timeline: "Today 14:30 · 32 teams · 1 tournament", what kind
// of copy it is, Go back, and for an automatic backup Add missing.
public sealed class UserHeroRow(AppServices services, string name)
{
    public string Name { get; } = name;
    public string IconUrl { get; } = services.Url($"/images/heroes-icons/{Uri.EscapeDataString(name)}.png");
    public ICommand RemoveCommand { get; } = new AsyncRelayCommand(() => DataQol.RemoveHeroAsync(services, name));
}

public sealed class RestorePointRow
{
    public RestorePointRow(RestorePoint point, Func<RestorePoint, Task> goBack, Func<RestorePoint, Task> addMissing)
    {
        Point = point;
        GoBackCommand = new AsyncRelayCommand(() => goBack(point));
        AddMissingCommand = new AsyncRelayCommand(() => addMissing(point));
    }

    public RestorePoint Point { get; }
    public ICommand GoBackCommand { get; }
    public ICommand AddMissingCommand { get; }
    public bool CanAddMissing => Point.Kind == "backup";
    public string Text => DataSafety.Describe(Point);
    public string KindText => Loc.T(Point.Kind == "copy" ? $"Point.Copy.{Point.Reason}" : "Point.Backup");
}
