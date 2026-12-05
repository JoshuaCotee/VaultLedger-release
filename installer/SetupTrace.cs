using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;

namespace VaultLedger.Setup
{
    internal sealed class SetupTrace : IDisposable
    {
        private readonly StreamWriter output;
        private readonly Stopwatch clock = Stopwatch.StartNew();
        public SetupTrace(string path)
        {
            output = new StreamWriter(new FileStream(Path.GetFullPath(path), FileMode.CreateNew, FileAccess.Write, FileShare.Read));
            output.AutoFlush = true;
        }
        public void Record(string action, string value)
        {
            output.WriteLine(clock.ElapsedMilliseconds.ToString(CultureInfo.InvariantCulture) + "\t" + action + "\t" + value.Replace('\t',' ').Replace('\r',' ').Replace('\n',' '));
        }
        public void Dispose() { output.Dispose(); }
    }
}
