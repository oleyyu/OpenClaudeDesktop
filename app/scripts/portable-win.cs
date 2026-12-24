using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Drawing;

[assembly: AssemblyTitle("OpenClaude Desktop")]
[assembly: AssemblyProduct("OpenClaude Desktop")]
[assembly: AssemblyVersion("0.3.1.0")]

static class Portable {
    const string Exe = "OpenClaude Desktop.exe";
    const string Prefix = "OpenClaude Desktop-win32-x64/";

    static void Extract(string target, IProgress<int> progress) {
        // Keep staging as short as the final path for the nested npm packages.
        var staging = Path.Combine(Path.GetDirectoryName(target), Guid.NewGuid().ToString("N").Substring(0, 16));
        Directory.CreateDirectory(staging);
        try {
            using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("desktop.zip"))
            using (var zip = new ZipArchive(stream, ZipArchiveMode.Read)) {
                int count = 0;
                foreach (var entry in zip.Entries) {
                    var name = entry.FullName.Replace('\\', '/');
                    if (!name.StartsWith(Prefix, StringComparison.Ordinal) || name.Contains(":"))
                        throw new InvalidDataException("Unexpected archive path.");
                    if (name == Prefix) continue;
                    var file = Path.GetFullPath(Path.Combine(staging, name.Substring(Prefix.Length)));
                    if (!file.StartsWith(staging + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException("Invalid archive path.");
                    if (name.EndsWith("/")) Directory.CreateDirectory(file);
                    else {
                        Directory.CreateDirectory(Path.GetDirectoryName(file));
                        using (var input = entry.Open())
                        using (var output = new FileStream(file, FileMode.CreateNew, FileAccess.Write))
                            input.CopyTo(output);
                    }
                    if (++count % 150 == 0) progress.Report(count * 100 / zip.Entries.Count);
                }
            }
            foreach (var file in new [] { Exe, @"resources\app.asar", @"resources\win-host.exe", @"resources\harness\bin\codex-app-server.mjs" })
                if (!File.Exists(Path.Combine(staging, file))) throw new InvalidDataException("Missing " + file);
            try { Directory.Move(staging, target); }
            catch (IOException) { if (!File.Exists(Path.Combine(target, Exe))) throw; }
        } finally {
            if (Directory.Exists(staging)) Directory.Delete(staging, true);
        }
    }

    static void Launch(string dir) {
        Process.Start(new ProcessStartInfo(Path.Combine(dir, Exe)) { WorkingDirectory = dir, UseShellExecute = false });
    }

    [STAThread]
    static int Main() {
        AppContext.SetSwitch("Switch.System.IO.UseLegacyPathHandling", false);
        AppContext.SetSwitch("Switch.System.IO.BlockLongPaths", false);
        Application.EnableVisualStyles();
        var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "OpenClaude", Assembly.GetExecutingAssembly().ManifestModule.ModuleVersionId.ToString("N").Substring(0, 16));
        try {
            if (File.Exists(Path.Combine(dir, Exe))) { Launch(dir); return 0; }
            using (var form = new Form { Text = "OpenClaude Desktop", ClientSize = new Size(390, 98),
                StartPosition = FormStartPosition.CenterScreen, FormBorderStyle = FormBorderStyle.FixedDialog,
                ControlBox = false, Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath) }) {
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
            Launch(dir);
            return 0;
        } catch (Exception ex) {
            Console.Error.WriteLine(ex);
            MessageBox.Show(ex.Message, "OpenClaude Desktop", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
