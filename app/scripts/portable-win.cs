using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Drawing;

[assembly: AssemblyTitle("OpenClaude Desktop")]
[assembly: AssemblyProduct("OpenClaude Desktop")]
[assembly: AssemblyVersion("0.3.1.0")]

static class Portable {
    const string Exe = "OpenClaude Desktop.exe";
    const string LegacyPrefix = "OpenClaude Desktop-win32-x64/";

    // Prepend the Win32 extended-length prefix so .NET Framework 4.x FileStream/Directory calls bypass
    // the 260-char MAX_PATH limit on default Windows 10/11 (even when LongPathsEnabled=0 in the registry).
    static string ToLongPath(string path) {
        if (string.IsNullOrEmpty(path)) return path;
        var full = Path.GetFullPath(path);
        if (full.StartsWith(@"\\?\", StringComparison.Ordinal)) return full;
        if (full.StartsWith(@"\\", StringComparison.Ordinal)) return @"\\?\UNC\" + full.Substring(2);
        return @"\\?\" + full;
    }

    static string QuoteWindowsArg(string arg) {
        if (arg == null) return "\"\"";
        if (arg.Length > 0 && arg.IndexOfAny(new[] { ' ', '\t', '\n', '\v', '"' }) < 0) return arg;
        var sb = new StringBuilder();
        sb.Append('"');
        int backslashes = 0;
        foreach (var ch in arg) {
            if (ch == '\\') {
                backslashes++;
            } else if (ch == '"') {
                sb.Append('\\', backslashes * 2 + 1);
                sb.Append('"');
                backslashes = 0;
            } else {
                if (backslashes > 0) {
                    sb.Append('\\', backslashes);
                    backslashes = 0;
                }
                sb.Append(ch);
            }
        }
        if (backslashes > 0) sb.Append('\\', backslashes * 2);
        sb.Append('"');
        return sb.ToString();
    }

    static string FormatArguments(string[] args) {
        if (args == null || args.Length == 0) return "";
        return string.Join(" ", Array.ConvertAll(args, QuoteWindowsArg));
    }

    static void Extract(string target, IProgress<int> progress) {
        // Keep staging as short as the final path for the nested npm packages.
        var targetFull = Path.GetFullPath(target);
        var staging = Path.GetFullPath(Path.Combine(Path.GetDirectoryName(targetFull), Guid.NewGuid().ToString("N").Substring(0, 16)));
        var stagingPrefix = staging.EndsWith(Path.DirectorySeparatorChar.ToString(), StringComparison.Ordinal)
            ? staging
            : staging + Path.DirectorySeparatorChar;
        Directory.CreateDirectory(ToLongPath(staging));
        try {
            using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("desktop.zip"))
            using (var zip = new ZipArchive(stream, ZipArchiveMode.Read)) {
                int count = 0;
                int total = Math.Max(1, zip.Entries.Count);
                foreach (var entry in zip.Entries) {
                    var name = entry.FullName.Replace('\\', '/');
                    if (string.IsNullOrEmpty(name) || name.StartsWith("/", StringComparison.Ordinal) || name.Contains(":"))
                        throw new InvalidDataException("Unexpected archive path.");
                    if (name.StartsWith(LegacyPrefix, StringComparison.Ordinal)) {
                        name = name.Substring(LegacyPrefix.Length);
                        if (name.Length == 0) continue;
                    }
                    var isDir = name.EndsWith("/", StringComparison.Ordinal);
                    var rel = name.TrimEnd('/').Replace('/', Path.DirectorySeparatorChar);
                    if (rel.Length == 0) continue;
                    var file = Path.GetFullPath(Path.Combine(staging, rel));
                    if (!file.StartsWith(stagingPrefix, StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException("Invalid archive path.");
                    if (isDir) Directory.CreateDirectory(ToLongPath(file));
                    else {
                        Directory.CreateDirectory(ToLongPath(Path.GetDirectoryName(file)));
                        using (var input = entry.Open())
                        using (var output = new FileStream(ToLongPath(file), FileMode.CreateNew, FileAccess.Write))
                            input.CopyTo(output);
                    }
                    if (++count % 150 == 0) progress.Report(Math.Min(100, count * 100 / total));
                }
            }
            foreach (var file in new [] { Exe, @"resources\app.asar", @"resources\win-host.exe", @"resources\harness\bin\codex-app-server.mjs" })
                if (!File.Exists(ToLongPath(Path.Combine(staging, file)))) throw new InvalidDataException("Missing " + file);
            try { Directory.Move(ToLongPath(staging), ToLongPath(targetFull)); }
            catch (IOException) { if (!File.Exists(ToLongPath(Path.Combine(targetFull, Exe)))) throw; }
        } finally {
            if (Directory.Exists(ToLongPath(staging))) Directory.Delete(ToLongPath(staging), true);
        }
    }

    static void Launch(string dir, string[] args) {
        Process.Start(new ProcessStartInfo(Path.Combine(dir, Exe)) {
            WorkingDirectory = dir,
            UseShellExecute = false,
            Arguments = FormatArguments(args),
        });
    }

    [STAThread]
    static int Main(string[] args) {
        AppContext.SetSwitch("Switch.System.IO.UseLegacyPathHandling", false);
        AppContext.SetSwitch("Switch.System.IO.BlockLongPaths", false);
        Application.EnableVisualStyles();
        var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "OpenClaude", Assembly.GetExecutingAssembly().ManifestModule.ModuleVersionId.ToString("N").Substring(0, 16));
        try {
            if (File.Exists(ToLongPath(Path.Combine(dir, Exe)))) { Launch(dir, args); return 0; }
            using (var form = new Form { Text = "OpenClaude Desktop", ClientSize = new Size(390, 98),
                StartPosition = FormStartPosition.CenterScreen, FormBorderStyle = FormBorderStyle.FixedDialog,
                ControlBox = false }) {
                try { form.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
                var bar = new ProgressBar { Left = 24, Top = 53, Width = 342, Height = 12 };
                form.Controls.Add(new Label { Text = "Preparing OpenClaude Desktop for first use…", AutoSize = true,
                    Left = 22, Top = 21, Font = SystemFonts.MessageBoxFont });
                form.Controls.Add(bar);
                Exception failure = null;
                form.Shown += async delegate {
                    var progress = new Progress<int>(n => bar.Value = n);
                    try { await Task.Run(() => Extract(dir, progress)); }
                    catch (Exception ex) { failure = ex; }
                    form.Close();
                };
                Application.Run(form);
                if (failure != null) throw failure;
            }
            Launch(dir, args);
            return 0;
        } catch (Exception ex) {
            Console.Error.WriteLine(ex);
            MessageBox.Show(ex.Message, "OpenClaude Desktop", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
