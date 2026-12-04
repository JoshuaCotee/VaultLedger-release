'use client';
import { useState } from 'react';
import { useTheme } from 'next-themes';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Sun,
  Moon,
  Monitor,
  UserRound,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useVault } from './context';
import { Button } from '../ui/button';
import { Field, Input, Spinner } from '../ui/controls';
import { CurrencySelect } from '../ui/currency-select';
import { currencyInfo } from '@/lib/ledger/currencies';
import type { WorkspacePreferences } from '@/lib/vault/preferences-model';
export function Onboarding() {
  const v = useVault(),
    { setTheme } = useTheme();
  const [step, setStep] = useState(0),
    [name, setName] = useState(''),
    [currency, setCurrency] = useState('USD'),
    [appearance, setAppearance] = useState<WorkspacePreferences['appearance']>('system'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function finish() {
    setBusy(true);
    setError('');
    try {
      await v.savePreferences({ version: 1, name, currency, appearance });
      setTheme(appearance);
    } catch {
      setError('Unable to save your preferences. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="onboarding-shell">
      <div className="onboarding-brand">
        <ShieldCheck size={23} />
        VaultLedger
      </div>
      <section className="onboarding-card" aria-label="Welcome setup">
        <header className="onboarding-header">
          <span className="onboarding-icon">
            {step ? <Sparkles size={24} /> : <UserRound size={24} />}
          </span>
          <span className="eyebrow">MAKE YOURSELF AT HOME · {step + 1} OF 2</span>
          <h1>{step ? 'A space that feels like you.' : 'Welcome to your private workspace.'}</h1>
          <p className="muted">
            {step
              ? 'Choose a look you enjoy. You can change these preferences any time.'
              : 'A few personal touches, then you’re ready to go.'}
          </p>
        </header>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!step) {
              if (!currency) {
                setError('Choose your currency.');
                return;
              }
              if (name.trim()) {
                setStep(1);
                setError('');
              }
            } else void finish();
          }}
        >
          <div className="onboarding-body form-stack">
            {!step ? (
              <>
                <Field label="What should we call you?">
                  <Input
                    autoFocus
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    maxLength={60}
                    required
                    autoComplete="given-name"
                  />
                </Field>
                <Field label="Your default currency" hint="Used for new accounts.">
                  <CurrencySelect
                    value={currency}
                    onValueChange={setCurrency}
                    label="Default currency"
                  />
                </Field>
                <div className="onboarding-privacy">
                  <ShieldCheck size={18} />
                  <span>
                    Your name is encrypted with your vault. These preferences stay on this device.
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="appearance-options">
                  {(
                    [
                      { value: 'system', label: 'System', icon: Monitor },
                      { value: 'light', label: 'Light', icon: Sun },
                      { value: 'dark', label: 'Dark', icon: Moon },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.value}
                      className={`appearance-option ${appearance === item.value ? 'selected' : ''}`}
                      type="button"
                      aria-pressed={appearance === item.value}
                      onClick={() => {
                        setAppearance(item.value);
                        setTheme(item.value);
                      }}
                    >
                      <span className={`appearance-preview preview-${item.value}`}>
                        <i />
                        <i />
                        <i />
                      </span>
                      <span>
                        <item.icon size={17} />
                        {item.label}
                        {appearance === item.value && <Check size={15} />}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="onboarding-summary">
                  <span className="avatar">{name.trim().slice(0, 2).toUpperCase()}</span>
                  <div>
                    <strong>{name.trim()}</strong>
                    <p>
                      {currencyInfo(currency).symbol} · {currencyInfo(currency).name}
                    </p>
                  </div>
                  <span className="badge">Ready to begin</span>
                </div>
              </>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </div>
          <footer className="onboarding-footer">
            {step ? (
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setStep(0)}>
                <ArrowLeft size={16} />
                Back
              </Button>
            ) : (
              <span className="hint">Your vault, your preferences.</span>
            )}
            <Button type="submit" disabled={busy || !name.trim()}>
              {busy ? <Spinner /> : null}
              {step ? 'Open my workspace' : 'Continue'}
              {!busy && <ArrowRight size={16} />}
            </Button>
          </footer>
        </form>
      </section>
      <p className="onboarding-footnote">PRIVATE BY DESIGN · ENCRYPTED ON YOUR DEVICE</p>
    </main>
  );
}
