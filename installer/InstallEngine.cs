using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using Microsoft.Win32;

namespace VaultLedger.Setup
{
    internal static class InstallEngine
    {
        public static string DefaultLocation()
        {
            using (var key = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\" + BuildInfo.Product))
            {
                var existing = key == null ? null : key.GetValue("InstallLocation") as string;
                if (!String.IsNullOrWhiteSpace(existing))
                {
                    try { return ValidateLocation(existing.Trim('"')); }
                    catch (ArgumentException) { }
                }
            }
            return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), BuildInfo.Product);
        }

        public static string ValidateLocation(string path)
        {
            if (String.IsNullOrWhiteSpace(path) || path.IndexOfAny(new[] {'"','\r','\n','\0'}) >= 0 || !Path.IsPathRooted(path) || Path.GetPathRoot(path).Length != 3 || path.StartsWith(@"\\"))
                throw new ArgumentException("Choose a folder on a local drive.");
            string full = Path.GetFullPath(path).TrimEnd(Path.DirectorySeparatorChar);
            if (full.Length <= Path.GetPathRoot(full).Length)
                throw new ArgumentException("Choose an installation folder, rather than a drive root.");
            return full;
        }

        public static bool AppIsRunning()
        {
            foreach (var process in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(BuildInfo.Binary)))
            {
                using (process) { if (!process.HasExited) return true; }
            }
            return false;
        }

        public static void VerifyPayload()
        {
            using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("Payload"))
            using (var sha = SHA256.Create())
            {
                if (stream == null || BitConverter.ToString(sha.ComputeHash(stream)).Replace("-", "").ToLowerInvariant() != BuildInfo.PayloadHash)
                    throw new InvalidDataException("The installer is damaged. Download a fresh copy.");
            }
        }

        public static void Install(string location, Action<string> status)
        {
            location = ValidateLocation(location);
            if (!Environment.Is64BitOperatingSystem) throw new InvalidOperationException("VaultLedger needs 64-bit Windows.");
            if (AppIsRunning()) throw new InvalidOperationException("Close " + BuildInfo.Product + " and try again.");
            status("Checking installer…");
            VerifyPayload();
            string folder = Path.Combine(Path.GetTempPath(), "VaultLedger-" + Guid.NewGuid().ToString("N"));
            var permissions = new DirectorySecurity();
            permissions.SetAccessRuleProtection(true, false);
            foreach (var sid in new[] { WindowsIdentity.GetCurrent().User, new SecurityIdentifier(WellKnownSidType.LocalSystemSid, null), new SecurityIdentifier(WellKnownSidType.BuiltinAdministratorsSid, null) })
                permissions.AddAccessRule(new FileSystemAccessRule(sid, FileSystemRights.FullControl, InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit, PropagationFlags.None, AccessControlType.Allow));
            Directory.CreateDirectory(folder, permissions);
            string payload = Path.Combine(folder, "install.exe");
            try
            {
                using (var input = Assembly.GetExecutingAssembly().GetManifestResourceStream("Payload"))
                using (var output = new FileStream(payload, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                    input.CopyTo(output);
                status("Installing " + BuildInfo.Product + "…");
                var start = new ProcessStartInfo(payload, "/S /D=" + location) { UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = folder };
                using (var process = Process.Start(start))
                {
                    process.WaitForExit();
                    if (process.ExitCode != 0) throw new InvalidOperationException("Installation did not finish (code " + process.ExitCode + "). Try again.");
                }
                string installed = Path.Combine(location, BuildInfo.Binary);
                if (!File.Exists(installed) || FileVersionInfo.GetVersionInfo(installed).ProductVersion != BuildInfo.Version)
                    throw new InvalidOperationException("The installed version could not be verified. Try again.");
            }
            finally
            {
                try { if (File.Exists(payload)) File.Delete(payload); Directory.Delete(folder, false); }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
        }
    }
}
