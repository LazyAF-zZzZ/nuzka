using System.IO;

namespace RovOverlay.Desktop.Services;

// A --port run attaches to a throwaway backend. It must never read or write the installed app's settings, and must
// open beside the operator's own Nuzka 4 instead of saying "already open".
public static class TestRun
{
    public static string SettingsRoot(int port) => Path.Combine(Path.GetTempPath(), $"Nuzka4-test-{port}");

    // The single-instance mutex: one real app per machine; one per test port (live or snapshot) otherwise.
    public static string InstanceName(int? port, bool snapshot) => port is not { } p
        ? (snapshot ? "Nuzka4.Snapshot." : "Nuzka4.Desktop")
        : snapshot ? $"Nuzka4.Snapshot.{p}" : $"Nuzka4.Test.{p}";
}
