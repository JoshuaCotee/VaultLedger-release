import { Download, Monitor } from 'lucide-react';
import { AuthFrame } from '../auth/auth-frame';
import { Button } from '../ui/button';
import { SupportButton, DeveloperButton } from '../support/support-modal';
export function DownloadView() {
  return (
    <AuthFrame>
      <span className="auth-glyph">
        <Monitor size={27} />
      </span>
      <span className="eyebrow">VAULTLEDGER FOR WINDOWS</span>
      <h2>Your vault. On your PC.</h2>
      <p className="muted">
        Track your accounts offline. Your records stay on your PC, with post-quantum protection.
      </p>
      <div className="form-stack">
        <Button asChild>
          <a href="https://github.com/JoshuaCotee/VaultLedger-release/releases/latest/download/VaultLedger-Windows-x64-Setup.exe">
            <Download size={18} /> Download Windows installer
          </a>
        </Button>
        <Button asChild variant="secondary">
          <a
            href="https://github.com/JoshuaCotee/VaultLedger-release/releases/latest"
            target="_blank"
            rel="noreferrer"
          >
            View releases and file checksums
          </a>
        </Button>
        <p className="hint">Windows 10/11 · 64-bit · Version 1.0.1</p>
        <SupportButton />
        <DeveloperButton />
      </div>
    </AuthFrame>
  );
}
