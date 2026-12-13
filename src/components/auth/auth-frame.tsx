import { VaultMark } from '../brand/vault-mark';
import { isMacOS } from '@/lib/desktop/native';
import { LockKeyhole, Fingerprint, ShieldCheck } from 'lucide-react';
/** The VaultLedger mark: a vault door on a lime tile, with the name beside it. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand">
      <VaultMark size={30} />
      {!compact && <span>VaultLedger</span>}
    </span>
  );
}
/** The first-run steps, shown across the setup screens. */
export const SETUP_STEPS = [
  'Where to keep it',
  'Lock it',
  'About you',
  'People',
  'Accounts',
  'Look',
] as const;
export function SetupSteps({ step }: { step: number }) {
  return (
    <div className="setup-steps">
      <span className="setup-steps-label">
        Step {step + 1} of {SETUP_STEPS.length} · {SETUP_STEPS[step]}
      </span>
      <ol aria-label="Setup progress">
        {SETUP_STEPS.map((name, i) => (
          <li
            key={name}
            className={i < step ? 'done' : i === step ? 'current' : undefined}
            aria-current={i === step ? 'step' : undefined}
          >
            <span className="sr-only">{name}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
export function AuthFrame({
  children,
  step,
  unlockLabel,
}: {
  children: React.ReactNode;
  unlockLabel?: string;
  /** The first-run step this screen is, if it is part of setup. */
  step?: number;
}) {
  return (
    <main className="auth-layout">
      <section className="auth-story">
        <Logo />
        <div className="auth-message">
          <h1>
            Every account,
            <br />
            every person,
            <br />
            <span>one calm view.</span>
          </h1>
          <p className="auth-pq">Safe even from future quantum computers.</p>
          <div className="auth-features">
            <span>
              <ShieldCheck size={16} /> Post-quantum encrypted
            </span>
            <span>
              <Fingerprint size={16} />{' '}
              {isMacOS ? unlockLabel || 'Device unlock' : 'PIN or Windows Hello'}
            </span>
          </div>
        </div>
        <svg className="auth-contours" viewBox="0 0 360 260" aria-hidden="true">
          <path d="M40 200c40-60 120-40 160-90s90-70 150-40" />
          <path d="M60 220c40-50 120-30 165-80s85-60 140-35" />
          <path d="M80 240c40-40 115-25 165-70s80-50 130-30" />
          <path d="M20 180c40-70 125-50 160-100s95-80 170-50" />
          <path d="M0 160c40-80 130-60 160-110s100-90 190-60" />
          <ellipse cx="250" cy="70" rx="40" ry="22" />
          <ellipse cx="250" cy="70" rx="20" ry="10" />
        </svg>
      </section>
      <section className="auth-content">
        <div className="auth-mobile-brand">
          <Logo />
        </div>
        <div className="auth-form-panel">
          {step !== undefined && <SetupSteps step={step} />}
          {children}
        </div>
        <p className="auth-bottom">
          <LockKeyhole size={14} /> Encrypted on this device
        </p>
      </section>
    </main>
  );
}
