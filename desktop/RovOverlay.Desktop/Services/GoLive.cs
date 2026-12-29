using RovOverlay.Desktop.Models;

namespace RovOverlay.Desktop.Services;

// Every "put on air" button goes through here. Viewers see the swap at once and a running draft's clock
// stops, so it asks first while another match is still on air (docs/PLAN.md §3).
public static class GoLive
{
    // True when the match is on air afterwards; false when the operator said no or the server refused.
    public static async Task<bool> PutOnAirAsync(AppServices services, string matchId, string teams)
    {
        LiveInfo? live = null;
        try
        {
            live = (await services.Api.GetAsync<LiveResponse>("/api/live-match")).Live;
        }
        catch
        {
            // Cannot ask the server; the go-live below then fails and says why.
        }

        var onAir = live is { MatchId: not null, Winner: null };
        // Already on air: going live again would stop its draft clock and reload the board, for nothing.
        if (onAir && live!.MatchId == matchId) return true;
        if (onAir && !Dialogs.Confirm(Loc.T("OnAir.ReplaceTitle"),
                [Loc.F("OnAir.ReplaceBody", live!.MatchLabel ?? "", teams)], Loc.T("OnAir.PutOnAir")))
            return false;
        try
        {
            var reply = await services.Api.PostAsync<GoLiveReply>($"/api/matches/{Uri.EscapeDataString(matchId)}/live", null);
            Toasts.Info(Loc.F("Bracket.OnAir", reply.Live.GameNo ?? 1));
            return true;
        }
        catch (Exception error)
        {
            Toasts.Error(error.Message);
            return false;
        }
    }
}
