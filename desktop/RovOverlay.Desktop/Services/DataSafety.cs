using RovOverlay.Desktop.Models;

namespace RovOverlay.Desktop.Services;

// "Go back to this point" and the question asked at start when the backend's check found the
// tournament data damaged or shrunk (B1, docs/PLAN.md "Data safety").
//
// The rules live in the backend (server/services/data-safety.ts). This side only asks, stops
// the backend and starts it again with the chosen point: the backend can't swap a database it
// has open, and it has no window to ask in.
public static class DataSafety
{
    // "Today 14:30 · 32 teams · 1 tournament": the words the go-back question and the list use.
    public static string Describe(RestorePoint p) =>
        p.Teams is int teams
            ? $"{When(p.At)} · {Loc.F("Point.Counts", teams, p.Tournaments ?? 0)}"
            : $"{When(p.At)} · {Loc.T("Point.Unknown")}";

    // Local time in the app's language; today and yesterday by name.
    public static string When(long at)
    {
        var local = DateTimeOffset.FromUnixTimeMilliseconds(at).ToLocalTime();
        var time = local.ToString("HH:mm", Loc.Instance.Culture);
        var day = local.Date;
        if (day == DateTime.Today) return Loc.F("Point.Today", time);
        if (day == DateTime.Today.AddDays(-1)) return Loc.F("Point.Yesterday", time);
        return local.ToString("d MMM yyyy  HH:mm", Loc.Instance.Culture);
    }

    public static async Task CheckAtStartAsync(AppServices services, Action openSettings)
    {
        var status = services.Backend.Info?.Db;
        if (status is null or "none" or "ok") return;

        List<RestorePoint> points;
        try { points = (await services.Api.GetAsync<RestorePointList>("/api/backup/points")).Points; }
        catch { points = []; }

        // A raw copy can't help when the trouble is the schema: going back to it meets the same
        // migration (or the same newer version) again. A backup fills a fresh database instead.
        var best = points.FirstOrDefault(p => (p.Teams ?? 0) + (p.Tournaments ?? 0) > 0
            && (status is not ("migrationFailed" or "tooNew") || p.Kind == "backup"));

        var body = new List<string> { Loc.T($"DataCheck.{status}") };
        if (!string.IsNullOrWhiteSpace(services.Backend.Info?.DbMessage)) body.Add(services.Backend.Info!.DbMessage!);

        if (best is null)
        {
            body.Add(Loc.T("DataCheck.NoPoint"));
            if (Dialogs.Confirm(Loc.T("DataCheck.Title"), body, Loc.T("DataCheck.OpenSettings"))) openSettings();
            return;
        }

        body.Add(Loc.F("DataCheck.Offer", Describe(best)));
        body.Add(Loc.T("GoBack.Safe"));
        if (Dialogs.Confirm(Loc.T("DataCheck.Title"), body, Loc.T("GoBack.Button")))
        {
            await GoBackAsync(services, best, ask: false);
        }
        else if (status == "shrunk")
        {
            // Kept on purpose (every team deleted): stop asking until the next loss.
            try { await services.Api.PostAsync<object>("/api/backup/accept-shrink", null); } catch { /* asked again next start */ }
        }
    }

    public static async Task<bool> GoBackAsync(AppServices services, RestorePoint point, bool ask = true)
    {
        if (ask && !Dialogs.Confirm(Loc.F("GoBack.Title", Describe(point)),
                [Loc.T("GoBack.Body"), Loc.T("GoBack.Safe")], Loc.T("GoBack.Button")))
            return false;

        try
        {
            await services.Backend.RestartAsync(point.Id);
        }
        catch (Exception e)
        {
            Toasts.Error(e.Message);
            return false;
        }

        var outcome = services.Backend.Info?.Restore;
        if (outcome is { Ok: true }) Toasts.Info(Loc.F("GoBack.Done", Describe(point)));
        else Toasts.Error(Loc.F("GoBack.Failed", outcome?.Error ?? "?"));
        services.AnnounceEverythingChanged();
        return outcome is { Ok: true };
    }
}
