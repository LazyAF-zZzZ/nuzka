using System.IO;
using System.Text;
using System.Text.RegularExpressions;

namespace RovOverlay.Desktop.Services;

// The backend's output kept on disk, and a copy of it that the operator can paste into a support message.
// Still no telemetry: nothing leaves this PC unless the operator pastes it somewhere themselves.
// No WPF in this file: RovOverlay.Desktop.Checks compiles it too.
public static class DiagnosticsText
{
    public const string Profile = "%USERPROFILE%";

    // Logged paths hold the Windows user name (C:\Users\<name>\AppData\Roaming\Nuzka4\...), so every copy
    // shows %USERPROFILE% in its place. A supporter key never belongs in a copy either, whole or in part.
    public static string Redact(string text, string? userProfile, string? userName)
    {
        if (string.IsNullOrEmpty(text)) return text;
        if (!string.IsNullOrWhiteSpace(userProfile))
        {
            var profile = userProfile.TrimEnd('\\', '/');
            foreach (var form in new[] { profile, profile.Replace('\\', '/') }.Distinct())
                text = Regex.Replace(text, Regex.Escape(form), Profile, RegexOptions.IgnoreCase);
        }
        // Another drive or a profile that was moved: any X:\Users\<name> left. A name may contain spaces.
        text = Regex.Replace(text, @"\b[A-Za-z]:[\\/]+Users[\\/]+[^\\/\r\n""'<>|:*?]+", Profile, RegexOptions.IgnoreCase);
        // The bare name elsewhere (a OneDrive folder, a machine-name\user pair). Short names would hit ordinary words.
        if (!string.IsNullOrWhiteSpace(userName) && userName.Trim().Length >= 3)
            text = Regex.Replace(text, $@"(?<![\w%]){Regex.Escape(userName.Trim())}(?![\w%])", "<user>", RegexOptions.IgnoreCase);
        // Supporter keys: "RVS1-<claims>.<signature>" (backend/server/domain/supporter.ts). A pasted key may hold
        // spaces anywhere, so the rest of its line goes with it.
        text = Regex.Replace(text, @"RVS1-[^\r\n]*", "RVS1-(removed)");
        return text;
    }

    // What "Copy diagnostics" puts on the clipboard: facts about this install, then the newest log lines.
    public static string Report(IEnumerable<string> facts, IEnumerable<string> logLines, string? startupErrors,
        string? userProfile, string? userName)
    {
        var text = new StringBuilder();
        text.AppendLine("Nuzka diagnostics " + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"));
        foreach (var fact in facts) text.AppendLine(fact);
        text.AppendLine();
        text.AppendLine("--- backend log (newest last)");
        foreach (var line in logLines) text.AppendLine(line);
        if (!string.IsNullOrWhiteSpace(startupErrors))
        {
            text.AppendLine();
            text.AppendLine("--- startup-error.log (newest last)");
            text.AppendLine(startupErrors.TrimEnd());
        }
        return Redact(text.ToString(), userProfile, userName);
    }

    // The end of a text file that may be large or missing; never throws.
    public static string? Tail(string path, int maxChars)
    {
        try
        {
            if (!File.Exists(path)) return null;
            var text = File.ReadAllText(path);
            return text.Length <= maxChars ? text : text[^maxChars..];
        }
        catch
        {
            return null;
        }
    }
}

// A small log file that never grows without end: past maxBytes the file becomes <name>.1.log (replacing the
// one before) and a new one starts, so at most two files of maxBytes each are kept. Writing is best effort:
// a full disk or a locked file loses log lines, never the app.
public sealed class RollingLog(string path, long maxBytes = 256 * 1024)
{
    private readonly object _gate = new();

    public string Path { get; } = path;
    public string OldPath => System.IO.Path.ChangeExtension(Path, ".1.log");

    public void Write(string line)
    {
        lock (_gate)
        {
            try
            {
                Directory.CreateDirectory(System.IO.Path.GetDirectoryName(Path)!);
                var file = new FileInfo(Path);
                if (file.Exists && file.Length >= maxBytes) File.Move(Path, OldPath, overwrite: true);
                File.AppendAllText(Path, $"{DateTime.Now:yyyy-MM-dd HH:mm:ss}  {line}{Environment.NewLine}", Encoding.UTF8);
            }
            catch
            {
                // Logging must never be the reason the app stops.
            }
        }
    }

    // The newest lines across both files, oldest first.
    public IReadOnlyList<string> Tail(int maxLines)
    {
        lock (_gate)
        {
            var lines = new List<string>();
            foreach (var file in new[] { OldPath, Path })
            {
                try
                {
                    if (File.Exists(file)) lines.AddRange(File.ReadAllLines(file));
                }
                catch
                {
                    // An unreadable file is skipped; the other may still help.
                }
            }
            return lines.Count <= maxLines ? lines : lines.GetRange(lines.Count - maxLines, maxLines);
        }
    }
}
