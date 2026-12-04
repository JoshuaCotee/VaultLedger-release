import { ShieldCheck, LockKeyhole, Fingerprint } from 'lucide-react';
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand">
      <span className="brand-symbol">
        <ShieldCheck size={23} />
      </span>
      {!compact && <span>VaultLedger</span>}
    </span>
  );
}
export function AuthFrame({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth-layout">
      <section className="auth-story">
        <Logo />
        <div className="auth-message">
          <span className="eyebrow">A PRIVATE SPACE FOR YOUR FINANCES</span>
          <h1>
            Your money.
            <br />
            Your records.
            <br />
            <span>Your control.</span>
          </h1>
          <p>A clear view of every account, with privacy built into every entry.</p>
          <div className="auth-features">
            <span>
              <LockKeyhole size={17} /> Post-quantum protection
            </span>
            <span>
              <Fingerprint size={17} /> PIN or Windows Hello
            </span>
          </div>
        </div>
        <span className="auth-footnote">Built for clarity. Designed for privacy.</span>
        <div className="vault-art" aria-hidden>
          <span />
          <span />
          <span />
          <ShieldCheck />
        </div>
      </section>
      <section className="auth-content">
        <div className="auth-mobile-brand">
          <Logo />
        </div>
        <div className="auth-form-panel">{children}</div>
        <p className="auth-bottom">
          <LockKeyhole size={14} /> Your financial records are encrypted on your device.
        </p>
      </section>
    </main>
  );
}
