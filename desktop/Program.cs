using System;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("StoryBoard")]
[assembly: AssemblyProduct("StoryBoard")]
[assembly: AssemblyDescription("Video game dialogue editor")]
[assembly: AssemblyVersion("1.1.0.0")]

internal static class Program
{
    internal static readonly string Home = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "StoryBoard");

    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try
        {
            string runtime = Path.Combine(Home, "Runtime");
            Directory.CreateDirectory(runtime);
            var assembly = Assembly.GetExecutingAssembly();
            foreach (string name in assembly.GetManifestResourceNames())
            {
                if (name.StartsWith("site.")) continue;
                string path = Path.Combine(runtime, name);
                using (var source = assembly.GetManifestResourceStream(name))
                using (var copy = new MemoryStream())
                {
                    source.CopyTo(copy);
                    byte[] bytes = copy.ToArray();
                    if (!File.Exists(path) || !File.ReadAllBytes(path).SequenceEqual(bytes))
                        File.WriteAllBytes(path, bytes);
                }
            }
            AppDomain.CurrentDomain.AssemblyResolve += delegate(object sender, ResolveEventArgs args)
            {
                var name = new AssemblyName(args.Name).Name;
                if (name != "Microsoft.Web.WebView2.Core" && name != "Microsoft.Web.WebView2.WinForms")
                    return null;
                return Assembly.LoadFrom(Path.Combine(runtime, name + ".dll"));
            };
            RunEditor(runtime);
        }
        catch (Exception error)
        {
            ShowError(error);
        }
    }

    // wait til the WebView dlls are in place
    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
    private static void RunEditor(string runtime)
    {
        CoreWebView2Environment.SetLoaderDllFolderPath(runtime);
        using (var window = new EditorWindow()) Application.Run(window);
    }

    internal static void ShowError(Exception error)
    {
        MessageBox.Show("StoryBoard could not start.\n\n" + error.GetBaseException().Message +
            "\n\nCheck that Microsoft Edge WebView2 Runtime is installed and your local app folder is writable.",
            "StoryBoard", MessageBoxButtons.OK, MessageBoxIcon.Error);
    }
}

internal sealed class EditorWindow : Form
{
    private const string Origin = "https://storyboard.invalid/";
    private readonly WebView2 view = new WebView2();

    internal EditorWindow()
    {
        Text = "StoryBoard";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(660, 460);
        var space = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(Math.Min(1480, space.Width - 56), Math.Min(940, space.Height - 60));
        BackColor = Color.FromArgb(17, 18, 23);
        view.DefaultBackgroundColor = BackColor;
        view.Dock = DockStyle.Fill;
        Controls.Add(view);
    }

    protected override async void OnLoad(EventArgs args)
    {
        base.OnLoad(args);
        try
        {
            var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Home, "Profile"));
            if (IsDisposed) return;
            await view.EnsureCoreWebView2Async(environment);
            if (IsDisposed) return;
            var core = view.CoreWebView2;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsWebMessageEnabled = true;
            core.NewWindowRequested += (s, e) => e.Handled = true;
            core.NavigationStarting += (s, e) => e.Cancel = e.Uri != Origin + "index.html";
            core.DocumentTitleChanged += (s, e) => Text = core.DocumentTitle;
            core.AddWebResourceRequestedFilter(Origin + "*", CoreWebView2WebResourceContext.All);
            core.WebResourceRequested += (s, e) =>
            {
                // files are in the exe, no web server needed
                string path = new Uri(e.Request.Uri).AbsolutePath.TrimStart('/');
                var file = Assembly.GetExecutingAssembly().GetManifestResourceStream("site." + path);
                if (file == null)
                {
                    e.Response = environment.CreateWebResourceResponse(null, 404, "Not Found", "");
                    return;
                }
                string mime;
                switch (Path.GetExtension(path))
                {
                    case ".html": mime = "text/html; charset=utf-8"; break;
                    case ".css": mime = "text/css; charset=utf-8"; break;
                    case ".js": mime = "text/javascript; charset=utf-8"; break;
                    case ".svg": mime = "image/svg+xml"; break;
                    case ".woff2": mime = "font/woff2"; break;
                    default: mime = "application/octet-stream"; break;
                }
                e.Response = environment.CreateWebResourceResponse(file, 200, "OK",
                    "Content-Type: " + mime + "\r\nCache-Control: no-store");
            };
            core.WebMessageReceived += SaveExport;
            core.Navigate(Origin + "index.html");
        }
        catch (Exception error)
        {
            if (!IsDisposed) { Program.ShowError(error); Close(); }
        }
    }

    private void SaveExport(object sender, CoreWebView2WebMessageReceivedEventArgs args)
    {
        if (args.Source != Origin + "index.html") return;
        string message = args.TryGetWebMessageAsString();
        int split = message.IndexOf('\n');
        if (split < 1 || split > 128) return;
        string name = message.Substring(0, split);
        if (name.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0) return;
        string ext = Path.GetExtension(name).ToLowerInvariant();
        if (ext != ".csv" && ext != ".txt" && ext != ".json") return;

        // let Windows pick the actual path
        BeginInvoke((Action)delegate
        {
            try
            {
                using (var dialog = new SaveFileDialog())
                {
                    dialog.Title = "Export dialogue";
                    dialog.FileName = name;
                    dialog.DefaultExt = ext.Substring(1);
                    dialog.Filter = ext.Substring(1).ToUpperInvariant() + " (*" + ext + ")|*" + ext;
                    if (dialog.ShowDialog(this) != DialogResult.OK) return;
                    File.WriteAllText(dialog.FileName, message.Substring(split+1), new System.Text.UTF8Encoding(false));
                }
            }
            catch (Exception error)
            {
                MessageBox.Show(this, error.Message, "Unable to export", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        });
    }
}
