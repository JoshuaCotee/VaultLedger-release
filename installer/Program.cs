using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Threading;
using System.Globalization;

namespace VaultLedger.Setup
{
    internal static class Program
    {
        [STAThread]
        public static int Main(string[] args)
        {
            try
            {
                if (args.Length == 1 && args[0] == "--silent")
                {
                    InstallEngine.Install(InstallEngine.DefaultLocation(), delegate { });
                    return 0;
                }
                bool tracing = args.Length == 2 && args[0] == "--trace";
                var app = new Application { ShutdownMode = ShutdownMode.OnMainWindowClose };
                var setup = new SetupWindow(tracing ? args[1] : null);
                if (args.Length == 1 && args[0] == "--verify") { InstallEngine.VerifyPayload(); setup.Window.Close(); return 0; }
                if (args.Length != 0 && !tracing) return 2;
                return app.Run(setup.Window);
            }
            catch (Exception) { return 1; }
        }
    }

    internal sealed class SetupWindow
    {
        public Window Window { get; private set; }
        private readonly Button action, close, change;
        private readonly TextBlock message, status, locationLabel;
        private readonly FrameworkElement locationPanel, track, fill;
        private readonly TranslateTransform movement;
        private string location;
        private bool busy, complete;
        private readonly SetupTrace trace;
        private DispatcherTimer progressProbe;

        public SetupWindow(string tracePath = null)
        {
            if (tracePath != null) trace = new SetupTrace(tracePath);
            using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("Interface"))
                Window = (Window)XamlReader.Load(stream);
            Window.Title = BuildInfo.DisplayName + " Setup";
            ((TextBlock)Window.FindName("Edition")).Text = BuildInfo.DisplayName.ToUpperInvariant() + "  /  WINDOWS";
            ((TextBlock)Window.FindName("Version")).Text = "Version " + BuildInfo.Version + "  ·  Windows x64";
            action = (Button)Window.FindName("ActionButton");
            close = (Button)Window.FindName("CloseButton");
            change = (Button)Window.FindName("ChangeButton");
            message = (TextBlock)Window.FindName("Message");
            status = (TextBlock)Window.FindName("Status");
            locationLabel = (TextBlock)Window.FindName("Location");
            locationPanel = (FrameworkElement)Window.FindName("LocationPanel");
            track = (FrameworkElement)Window.FindName("ProgressTrack");
            fill = (FrameworkElement)Window.FindName("ProgressFill");
            movement = (TranslateTransform)Window.FindName("ProgressMove");
            location = InstallEngine.DefaultLocation();
            ShowLocation();
            bool installed = File.Exists(Path.Combine(location, BuildInfo.Binary));
            action.Content = installed ? "Update VaultLedger" : "Install VaultLedger";
            close.Click += delegate { Window.Close(); };
            Window.Closing += delegate(object sender, System.ComponentModel.CancelEventArgs e) { e.Cancel = busy; if (busy) Record("close-blocked", "installing"); };
            Window.Closed += delegate { if (progressProbe != null) progressProbe.Stop(); Record("window-closed", complete ? "completed" : "idle"); if (trace != null) trace.Dispose(); };
            Window.KeyDown += delegate(object sender, KeyEventArgs e) { if (e.Key == Key.Escape && !busy) Window.Close(); };
            ((FrameworkElement)Window.FindName("TitleArea")).MouseLeftButtonDown += delegate(object sender, MouseButtonEventArgs e)
            { if (e.OriginalSource is Grid || e.OriginalSource is TextBlock) Window.DragMove(); };
            change.Click += delegate
            {
                try
                {
                    string chosen = FolderPicker.Choose(new WindowInteropHelper(Window).Handle);
                    if (chosen == null) { Record("folder-picker", "cancelled"); return; }
                    location = InstallEngine.ValidateLocation(String.Equals(Path.GetFileName(chosen), BuildInfo.DisplayName, StringComparison.OrdinalIgnoreCase) ? chosen : Path.Combine(chosen, BuildInfo.DisplayName));
                    ShowLocation();
                    Record("folder-picker", "selected");
                }
                catch (Exception) { ShowError("That folder is unavailable. Choose another folder."); }
            };
            action.Click += async delegate
            {
                if (complete)
                {
                    try { Process.Start(new ProcessStartInfo(Path.Combine(location, BuildInfo.Binary)) { UseShellExecute = true }); Record("launch", "started"); Window.Close(); }
                    catch (Exception) { ShowError("Open " + BuildInfo.DisplayName + " from the Start menu."); }
                    return;
                }
                busy = true;
                Record("install-click", BuildInfo.Version);
                action.Visibility = locationPanel.Visibility = Visibility.Collapsed;
                close.IsEnabled = false;
                track.Visibility = status.Visibility = Visibility.Visible;
                status.Foreground = message.Foreground;
                message.Text = "Setting up VaultLedger…";
                status.Text = "Preparing installation…";
                movement.BeginAnimation(TranslateTransform.XProperty, new DoubleAnimation(-140, 524, TimeSpan.FromSeconds(1.5)) { RepeatBehavior = RepeatBehavior.Forever });
                if (trace != null) {
                    progressProbe = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(100) };
                    progressProbe.Tick += delegate { Record("progress", movement.X.ToString("F2", CultureInfo.InvariantCulture) + ";visible=" + track.IsVisible + ";close=" + close.IsEnabled); };
                    progressProbe.Start();
                }
                try
                {
                    await Task.Run(() => InstallEngine.Install(location, text => Window.Dispatcher.Invoke(new Action(() => { status.Text = text; Record("phase", text); }))));
                    complete = true;
                    message.Text = "You're all set.";
                    status.Text = BuildInfo.DisplayName + " is ready.";
                    action.Content = "Open VaultLedger";
                    Record("completed", BuildInfo.Version);
                }
                catch (Exception error)
                {
                    message.Text = "Let's try that again.";
                    ShowError(error is IOException || error is UnauthorizedAccessException ? "That folder is unavailable. Choose another folder." : error.Message);
                    Record("failed", status.Text);
                    locationPanel.Visibility = Visibility.Visible;
                    action.Content = "Try again";
                }
                finally
                {
                    if (progressProbe != null) progressProbe.Stop();
                    movement.BeginAnimation(TranslateTransform.XProperty, null);
                    movement.X = 0;
                    fill.Width = complete ? track.ActualWidth : 0;
                    busy = false;
                    close.IsEnabled = true;
                    action.Visibility = Visibility.Visible;
                }
            };
        }
        private void ShowLocation() { locationLabel.Text = location; locationLabel.ToolTip = location; }
        private void Record(string action, string value) { if (trace != null) trace.Record(action, value); }
        private void ShowError(string text) { status.Visibility = Visibility.Visible; status.Text = text; status.Foreground = new SolidColorBrush(Color.FromRgb(255, 122, 102)); }
    }
}
