using System.IO;
using System.Text.Json;
using Microsoft.Win32;
using RovOverlay.Desktop.ViewModels;

namespace RovOverlay.Desktop.Services;

// "Bring my events from Nuzka 3", its undo, and the message when Nuzka 3 is open beside Nuzka 4.
//
// The rules live in the backend (server/services/nuzka3-import.ts): it copies Nuzka 3's files and
// opens only the copies. This side finds Nuzka 3, asks, and for a first-run fill (or an undo)
// restarts the backend with the import as its restore point, the same restart as "go back".
// Nuzka 3 is never closed or killed from here: a kill skips its shutdown backup.
public static class Nuzka3Import
{
    public static string Root { get; set; } = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "RovOverlayTool3");

    // Nuzka 3's single-instance mutex (its App.xaml.cs). Opening it changes nothing for Nuzka 3.
    public static bool IsNuzka3Running()
    {
        if (!Mutex.TryOpenExisting("RovOverlayTool3.Desktop", out var mutex)) return false;
        mutex.Dispose();
        return true;
    }

    // Asks until Nuzka 3 is closed. False: the operator chose to keep both open.
    public static bool AskToCloseNuzka3(string reasonKey)
    {
        while (IsNuzka3Running())
        {
            if (!Dialogs.Choose(Loc.T("N3.OpenTitle"), [Loc.T(reasonKey)], Loc.T("N3.Closed"), Loc.T("N3.KeepBoth")))
                return false;
        }
        return true;
    }

    // Where Nuzka 3 was installed (the installer lets people pick any folder), for sounds kept in
    // the install folder before 3.4.1. A portable copy has no key: Choose folder covers it.
    private static string? InstallDir()
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\RovOverlayTool3");
            return key?.GetValue("InstallLocation") as string;
        }
        catch
        {
            return null;
        }
    }

    private static bool HasNuzka3Data => File.Exists(Path.Combine(Root, "data", "tournament.db"))
        || File.Exists(Path.Combine(Root, "data", "state.json"));

    // Once, on the first run that finds Nuzka 3 on this computer.
    public static async Task OfferAtFirstRunAsync(AppServices services, ShellViewModel shell)
    {
        var settings = services.Settings;
        if (settings.Nuzka3ImportOffered || !HasNuzka3Data) return;
        settings.Nuzka3ImportOffered = true;
        settings.Save();
        if (!Dialogs.Confirm(Loc.T("N3.OfferTitle"), [Loc.T("N3.OfferBody"), Loc.T("N3.Safe"), Loc.T("N3.LaterHint")], Loc.T("N3.Bring")))
            return;
        await RunAsync(services, shell, Root);
    }

    public static async Task ChooseFolderAsync(AppServices services, ShellViewModel shell)
    {
        var folder = Dialogs.PickFolder(Loc.T("N3.ChooseTitle"));
        if (folder is not null) await RunAsync(services, shell, folder);
    }

    // folder null: the backend looks in Nuzka 3's usual place.
    public static async Task RunAsync(AppServices services, ShellViewModel shell, string? folder)
    {
        if (folder is null && !HasNuzka3Data)
        {
            Toasts.Error(Loc.T("N3.NoData"));
            return;
        }
        if (!AskToCloseNuzka3("N3.CloseFirst"))
        {
            Toasts.Info(Loc.T("N3.KeptBoth"));
            return;
        }

        Nuzka3Prepared prepared;
        try
        {
            prepared = await services.Api.PostAsync<Nuzka3Prepared>("/api/import/nuzka3/prepare",
                new { path = folder ?? Root, installDir = InstallDir() });
        }
        catch (Exception e)
        {
            Toasts.Error(Loc.F("N3.Failed", e.Message));
            return;
        }

        var m = prepared.Manifest;
        var fill = m.Mode == "fill";
        var body = new List<string>
        {
            Loc.F("N3.Found", m.Summary.Teams, m.Summary.Tournaments, m.Summary.Matches),
            fill ? Loc.T("N3.Fill") : Loc.F("N3.Merge", prepared.AlreadyHere.Teams, prepared.AlreadyHere.Tournaments),
            Loc.T("N3.Safe")
        };
        if (!Dialogs.Confirm(Loc.T("N3.ConfirmTitle"), body, Loc.T("N3.Bring"))) return;

        try
        {
            if (fill)
            {
                await services.Backend.RestartAsync($"import-nuzka3-{m.Id}");
                var outcome = services.Backend.Info?.Restore;
                if (outcome is not { Ok: true }) throw new Exception(outcome?.Error ?? "?");
                CopyLanguage();
            }
            else
            {
                await services.Api.PostAsync<object>("/api/import/nuzka3/merge", new { id = m.Id });
            }
        }
        catch (Exception e)
        {
            Toasts.Error(Loc.F("N3.Failed", e.Message));
            services.AnnounceEverythingChanged();
            return;
        }

        services.Settings.ImportedFromNuzka3 = true;
        services.Settings.Save();
        services.AnnounceEverythingChanged();
        Toasts.Info(Loc.T("N3.Done"));

        if (Dialogs.Confirm(Loc.T("N3.ObsTitle"), [Loc.F("N3.ObsBody", services.Backend.Port)], Loc.T("N3.ShowObs")))
            shell.IsObsOpen = true;
    }

    public static async Task UndoAsync(AppServices services)
    {
        Nuzka3Status status;
        try { status = await services.Api.GetAsync<Nuzka3Status>("/api/import/nuzka3"); }
        catch (Exception e) { Toasts.Error(e.Message); return; }
        if (status.Last is not { Undone: null } last)
        {
            Toasts.Info(Loc.T("N3.UndoNothing"));
            return;
        }
        if (!Dialogs.Confirm(Loc.T("N3.UndoTitle"), [Loc.F("N3.UndoBody", DataSafety.When(last.Applied ?? last.At))], Loc.T("N3.Undo"), danger: true))
            return;
        try
        {
            await services.Backend.RestartAsync($"undo-nuzka3-{last.Id}");
            var outcome = services.Backend.Info?.Restore;
            if (outcome is not { Ok: true }) throw new Exception(outcome?.Error ?? "?");
            Toasts.Info(Loc.T("N3.UndoDone"));
        }
        catch (Exception e)
        {
            Toasts.Error(Loc.F("N3.Failed", e.Message));
        }
        services.AnnounceEverythingChanged();
    }

    // Only the language comes from Nuzka 3's settings.json: it also holds Nuzka 3's port and
    // update channel, which would point this app at Nuzka 3's server and feed.
    private static void CopyLanguage()
    {
        try
        {
            using var doc = JsonDocument.Parse(File.ReadAllText(Path.Combine(Root, "settings.json")));
            if (doc.RootElement.TryGetProperty("Language", out var lang) && lang.GetString() is "th" or "en")
                Loc.Instance.Language = lang.GetString()!;
        }
        catch
        {
            // No settings file, or a damaged one: the language stays as it is.
        }
    }
}

public sealed record Nuzka3Summary(int Teams, int Tournaments, int Matches);
public sealed record Nuzka3Manifest(string Id, string Mode, long At, Nuzka3Summary Summary, long? Applied = null, long? Undone = null);
public sealed record Nuzka3Counts(int Teams, int Tournaments);
public sealed record Nuzka3Prepared(Nuzka3Manifest Manifest, Nuzka3Counts AlreadyHere);
public sealed record Nuzka3Status(string? Found, Nuzka3Manifest? Last);
