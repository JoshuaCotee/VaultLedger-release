'use client';
import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Download, Fingerprint, History, KeyRound, ShieldCheck, Volume2 } from 'lucide-react';
import { toast } from 'sonner';
import { native, type StorageLocationInfo } from '@/lib/desktop/native';
import { appVersion } from '@/lib/app-version';
import { previewLockSound } from '@/hooks/use-vault-lock';
import { useVault } from '../vault/context';
import { PageHeader } from '../layout/page';
import { Button } from '../ui/button';
import { Checkbox, Field, Input, Modal, Select, Spinner } from '../ui/controls';
import { CurrencySelect } from '../ui/currency-select';
import { SupportButton, DeveloperButton } from '../support/support-modal';
import { PeopleEditor } from '../people/people-editor';
export function LocalSettings() {
  const v = useVault(),
    { theme, setTheme } = useTheme();
  const [name, setName] = useState(v.preferences?.name || ''),
    [currency, setCurrency] = useState(v.preferences?.currency || 'USD'),
    [idle, setIdle] = useState(localStorage.getItem('vaultledger.idle') || '10'),
    [sound, setSound] = useState(localStorage.getItem('vaultledger.lockSound') !== 'off'),
    [busy, setBusy] = useState(false),
    [device, setDevice] = useState(false),
    [location, setLocation] = useState(''),
    [history, setHistory] = useState<unknown[]>(),
    [historyOpen, setHistoryOpen] = useState(false);
  useEffect(() => {
    void native<StorageLocationInfo>('storage_location_info').then((info) =>
      setLocation(info.directory),
    );
  }, []);
  async function backup() {
    try {
      if (await native<boolean>('local_export_backup')) toast.success('Backup saved');
    } catch (e) {
      toast.error(String(e));
    }
  }
  return (
    <>
      <PageHeader title="Settings" />
      <div className="settings-grid">
        <section className="card">
          <header className="card-header">
            <h2>Preferences</h2>
          </header>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await v.savePreferences({
                  ...v.preferences!,
                  version: 1,
                  name,
                  currency: currency as NonNullable<typeof v.preferences>['currency'],
                  appearance: (theme || 'system') as 'system' | 'light' | 'dark',
                });
                toast.success('Preferences saved');
              } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Unable to save.');
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="settings-body form-stack">
              <Field label="Your name">
                <Input
                  required
                  value={name}
                  maxLength={60}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
              <Field label="Default currency">
                <CurrencySelect value={currency} onValueChange={setCurrency} />
              </Field>
              <Field label="Appearance">
                <Select value={theme || 'system'} onChange={(e) => setTheme(e.target.value)}>
                  <option value="system">System</option>
                  <option value="dark">Dark</option>
                  <option value="light">Light</option>
                </Select>
              </Field>
            </div>
            <footer className="modal-footer">
              <Button disabled={busy || v.working}>{busy && <Spinner />}Save preferences</Button>
            </footer>
          </form>
        </section>
        <section className="card" aria-labelledby="people-heading">
          <header className="card-header">
            <div>
              <h2 id="people-heading">People</h2>
              <p className="muted">Whose money you keep. Their entries show in their colour.</p>
            </div>
          </header>
          <div className="settings-body">
            <PeopleEditor
              people={v.preferences?.people || []}
              disabled={v.working}
              onChange={async (people) => {
                try {
                  await v.savePreferences({ ...v.preferences!, people });
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : 'Unable to save.');
                }
              }}
            />
          </div>
        </section>
        <section className="card">
          <header className="card-header">
            <h2>Security</h2>
          </header>
          <div className="settings-body form-stack">
            <Field
              label="Lock after inactivity"
              hint="Switching away locks after 5 minutes. A warning sounds 15 seconds before locking."
            >
              <Select
                value={idle}
                onChange={(e) => {
                  setIdle(e.target.value);
                  localStorage.setItem('vaultledger.idle', e.target.value);
                  window.dispatchEvent(new Event('vaultledger:lock-settings'));
                }}
              >
                {['1', '5', '10', '15', '30'].map((n) => (
                  <option key={n} value={n}>
                    {n} minutes
                  </option>
                ))}
              </Select>
            </Field>
            <label className="checkbox-label">
              <Checkbox
                checked={sound}
                onChange={(e) => {
                  setSound(e.target.checked);
                  localStorage.setItem('vaultledger.lockSound', e.target.checked ? 'on' : 'off');
                }}
              />
              <span>Lock warning sound</span>
            </label>
            <Button type="button" variant="info" onClick={previewLockSound}>
              <Volume2 size={17} />
              Preview sound
            </Button>
          </div>
          <div className="management-row">
            <div>
              <strong>Device unlock</strong>
              <p className="muted">Windows Hello or your vault PIN.</p>
            </div>
            <Button variant="secondary" size="small" onClick={() => setDevice(true)}>
              <Fingerprint size={16} />
              Change
            </Button>
          </div>
          <div className="management-row">
            <div>
              <strong>Post-quantum protection</strong>
              <p className="muted">Built to stay safe even from future quantum computers.</p>
            </div>
            <span className="pq-badge">
              <ShieldCheck size={15} /> Protected
            </span>
          </div>
        </section>
        <section className="card">
          <header className="card-header">
            <h2>Your data</h2>
          </header>
          <div className="management-row">
            <div>
              <strong>Encrypted backup</strong>
              <p className="muted">Restore with your recovery key.</p>
            </div>
            <Button size="small" onClick={() => void backup()}>
              <Download size={16} />
              Save backup
            </Button>
          </div>
          <div className="management-row">
            <div>
              <strong>Recent changes</strong>
            </div>
            <Button
              variant="secondary"
              size="small"
              onClick={() => {
                setHistory(undefined);
                setHistoryOpen(true);
                void v
                  .history()
                  .then(setHistory)
                  .catch(() => {
                    toast.error('Unable to read history.');
                    setHistory([]);
                  });
              }}
            >
              <History size={16} />
              View
            </Button>
          </div>
          <div className="management-row">
            <div>
              <strong>Data folder</strong>
              <p className="muted data-path">{location || 'Loading…'}</p>
            </div>
          </div>
        </section>
        <section className="card">
          <header className="card-header">
            <h2>Support VaultLedger</h2>
          </header>
          <div className="settings-body form-stack">
            <p className="muted">Like your private little ledger?</p>
            <SupportButton />
            <DeveloperButton />
            <p className="hint">VaultLedger {appVersion} · Windows</p>
          </div>
        </section>
      </div>
      <Modal open={device} onOpenChange={setDevice} title="Device unlock">
        <DeviceForm onDone={() => setDevice(false)} />
      </Modal>
      <Modal open={historyOpen} onOpenChange={setHistoryOpen} title="Recent changes">
        <div className="audit-history">
          {history ? (
            history.length ? (
              history.map((entry, i) => {
                const item = entry as { at: string; event: { action: string; entity: string } };
                return (
                  <div className="detail-row" key={i}>
                    <strong>
                      {item.event.action} ·{' '}
                      {item.event.entity === 'account_profiles' ? 'Account' : 'Transaction'}
                    </strong>
                    <span>{new Date(item.at).toLocaleString('en-US')}</span>
                  </div>
                );
              })
            ) : (
              <div className="empty">No changes yet.</div>
            )
          ) : (
            <div className="loading-panel">
              <Spinner />
              Opening history…
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
function DeviceForm({ onDone }: { onDone: () => void }) {
  const [method, setMethod] = useState('pin'),
    [current, setCurrent] = useState(''),
    [recover, setRecover] = useState(false),
    [hello, setHello] = useState(false),
    [oldPin, setOldPin] = useState(''),
    [pin, setPin] = useState(''),
    [confirmation, setConfirmation] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    void native<boolean>('hello_available').then(setHello);
    void native<{ method: string }>('local_status').then((s) => {
      setCurrent(s.method);
      setMethod(s.method);
    });
  }, []);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setError('');
        if (method === 'pin' && (!/^\d{6,12}$/.test(pin) || pin !== confirmation)) {
          setError('Enter matching 6–12 digit PINs.');
          return;
        }
        setBusy(true);
        try {
          await native('local_change_device', {
            method,
            pin: method === 'pin' ? pin : null,
            oldPin: oldPin || null,
            recoveryKey: recover,
          });
          toast.success('Device unlock updated');
          onDone();
        } catch (e) {
          setError(String(e));
        } finally {
          setBusy(false);
          setPin('');
          setConfirmation('');
          setOldPin('');
        }
      }}
    >
      <div className="modal-body form-stack">
        <Field label="Unlock with">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="pin">Vault PIN</option>
            {hello && <option value="hello">Windows Hello</option>}
          </Select>
        </Field>
        {current === 'pin' && !recover && (
          <Field label="Current PIN">
            <Input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              value={oldPin}
              onChange={(e) => setOldPin(e.target.value)}
              required
            />
          </Field>
        )}
        <Button type="button" variant="secondary" onClick={() => setRecover(!recover)}>
          <KeyRound size={16} />
          {recover ? 'Use current unlock' : 'Use recovery key'}
        </Button>
        {recover && <p className="hint">Choose your recovery key when you save.</p>}
        {method === 'pin' && (
          <>
            <Field label="New PIN">
              <Input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={12}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                required
              />
            </Field>
            <Field label="Confirm PIN">
              <Input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={12}
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value.replace(/\D/g, ''))}
                required
              />
            </Field>
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
      <footer className="modal-footer">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button disabled={busy}>
          {busy ? <Spinner /> : <KeyRound size={16} />}Save unlock method
        </Button>
      </footer>
    </form>
  );
}
