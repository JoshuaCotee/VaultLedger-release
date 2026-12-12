'use client';
import { useState } from 'react';
import { useTheme } from 'next-themes';
import { ArrowLeft, ArrowRight, Check, Sun, Moon, Monitor, Plus } from 'lucide-react';
import { useVault } from './context';
import { AuthFrame } from '../auth/auth-frame';
import { Button } from '../ui/button';
import { Field, Input, Select, Spinner } from '../ui/controls';
import { PeopleEditor } from '../people/people-editor';
import { fromOption, ME, personColor, toOption, type PersonRecord } from '@/lib/ledger/people';
import { CurrencySelect } from '../ui/currency-select';
import { AmountInput } from '../ui/amount-input';
import { currencyInfo } from '@/lib/ledger/currencies';
import { displayMoney, parseMoney } from '@/lib/ledger/calculate';
import { emptyBank, type AccountData } from '@/lib/ledger/model';
import { emptyProvider, type ProviderType } from '@/lib/ledger/providers';
import type { WorkspacePreferences } from '@/lib/vault/preferences-model';
/** Steps 3 to 5 of first-run setup; steps 1 and 2 are the folder and the unlock method. */
const FIRST = 2;
const KINDS: [ProviderType, string][] = [
  ['bank', 'Bank'],
  ['cash', 'Cash'],
  ['paypal', 'PayPal'],
  ['wise', 'Wise'],
  ['other', 'Other'],
];
export function Onboarding() {
  const v = useVault(),
    { setTheme } = useTheme();
  const [step, setStep] = useState(0),
    [name, setName] = useState(''),
    [currency, setCurrency] = useState('USD'),
    [appearance, setAppearance] = useState<WorkspacePreferences['appearance']>('system'),
    [accountName, setAccountName] = useState(''),
    [kind, setKind] = useState<ProviderType>('bank'),
    [opening, setOpening] = useState(''),
    [whose, setWhose] = useState(''),
    [peopleList, setPeopleList] = useState<PersonRecord[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const added = v.accounts;
  async function addAccount() {
    setError('');
    if (!accountName.trim()) {
      setError('Give the account a name, like Main bank or Cash.');
      return;
    }
    setBusy(true);
    try {
      await v.saveAccount({
        name: accountName.trim(),
        ...(whose.trim() ? { person: whose.trim() } : {}),
        currency: currency as AccountData['currency'],
        openingBalance: parseMoney(opening || '0', currency, true),
        archived: false,
        color: 'slate',
        icon: kind === 'cash' ? 'wallet' : 'bank',
        provider: emptyProvider(kind),
        bank: { ...emptyBank },
      });
      setAccountName('');
      setOpening('');
      setWhose('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to add the account.');
    } finally {
      setBusy(false);
    }
  }
  async function finish() {
    setBusy(true);
    setError('');
    try {
      await v.savePreferences({
        version: 1,
        name: name.trim(),
        currency,
        appearance,
        ...(peopleList.length ? { people: peopleList } : {}),
      });
      setTheme(appearance);
    } catch {
      setError('Unable to save your preferences. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  function next() {
    setError('');
    if (step === 0) {
      if (!name.trim()) return setError('Add your name, or a nickname.');
      if (!currency) return setError('Choose your currency.');
      setStep(1);
    } else if (step < 3) setStep(step + 1);
    else void finish();
  }
  const titles = [
    ['About you', 'Your name and main currency.'],
    ['People', 'Anyone else whose money you keep? Give each a colour.'],
    ['Your accounts', 'Add one now, or skip and add later.'],
    ['Pick a look', 'Change it any time in Settings.'],
  ] as const;
  return (
    <AuthFrame step={FIRST + step}>
      <h2>{titles[step][0]}</h2>
      <p className="muted">{titles[step][1]}</p>
      <form
        className="form-stack onboarding-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (step === 2 && accountName.trim()) void addAccount();
          else next();
        }}
      >
        {step === 1 && (
          <PeopleEditor people={peopleList} onChange={setPeopleList} disabled={busy} />
        )}
        {step === 0 && (
          <>
            <Field label="What should we call you?">
              <Input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                maxLength={60}
                autoComplete="given-name"
              />
            </Field>
            <Field label="Currency">
              <CurrencySelect
                value={currency}
                onValueChange={setCurrency}
                label="Default currency"
              />
            </Field>
          </>
        )}
        {step === 2 && (
          <>
            {added.length > 0 && (
              <ul className="onboarding-accounts" aria-label="Accounts added">
                {added.map((a) => (
                  <li key={a.id}>
                    <Check size={15} />
                    <strong>{a.name}</strong>
                    {a.person && (
                      <span
                        className="person-chip has-person"
                        style={
                          { '--person': personColor(a.person, peopleList) } as React.CSSProperties
                        }
                      >
                        {a.person}
                      </span>
                    )}
                    <span className="money">{displayMoney(a.openingBalance, a.currency)}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="onboarding-kinds" role="group" aria-label="Account type">
              {KINDS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={kind === value}
                  className={kind === value ? 'on' : undefined}
                  onClick={() => setKind(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <Field label="Account name">
              <Input
                autoFocus
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder={kind === 'cash' ? 'e.g. Cash wallet' : 'e.g. Main bank'}
                maxLength={100}
              />
            </Field>
            <div className="onboarding-pair">
              <Field label={`Balance (${currencyInfo(currency).code})`}>
                <AmountInput
                  name="opening"
                  value={opening}
                  onChange={setOpening}
                  onBlur={() => {}}
                  currency={currency}
                  allowNegative
                />
              </Field>
              {peopleList.length > 0 && (
                <Field label="Whose money is it?">
                  <Select
                    aria-label="Whose money is it?"
                    value={toOption(whose)}
                    onChange={(e) => setWhose(fromOption(e.target.value))}
                  >
                    <option value={ME}>{name.trim() ? `${name.trim()} (you)` : 'You'}</option>
                    {peopleList.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
            </div>
            <Button
              type="button"
              variant="secondary"
              disabled={busy || !accountName.trim()}
              onClick={() => void addAccount()}
            >
              {busy ? <Spinner /> : <Plus size={16} />}
              {added.length ? 'Add another account' : 'Add this account'}
            </Button>
          </>
        )}
        {step === 3 && (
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
                  {currencyInfo(currency).code} · {added.length}{' '}
                  {added.length === 1 ? 'account' : 'accounts'}
                </p>
              </div>
            </div>
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <footer className="onboarding-actions">
          {step > 0 ? (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setError('');
                setStep(step - 1);
              }}
            >
              <ArrowLeft size={16} /> Back
            </Button>
          ) : (
            <span />
          )}
          {step === 1 && !peopleList.length ? (
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setStep(2)}>
              Just me
            </Button>
          ) : null}
          {step === 2 && !added.length ? (
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setStep(3)}>
              Skip for now
            </Button>
          ) : null}
          <Button
            type="button"
            disabled={busy || (step === 0 && !name.trim())}
            onClick={() => next()}
          >
            {busy && step === 3 ? <Spinner /> : null}
            {step === 3 ? 'Open my workspace' : 'Continue'}
            {!(busy && step === 3) && <ArrowRight size={16} />}
          </Button>
        </footer>
      </form>
    </AuthFrame>
  );
}
