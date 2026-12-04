'use client';
import { useEffect, useState } from 'react';
import { Fingerprint, KeyRound, LockKeyhole, ArrowRight, FolderOpen } from 'lucide-react';
import { native } from '@/lib/desktop/native';
import { importKey, unbase64 } from '@/lib/encryption/crypto';
import { enableLockAudio } from '@/hooks/use-vault-lock';
import { AuthFrame } from '../auth/auth-frame';
import { Button } from '../ui/button';
import { Field, Input, Select, Spinner } from '../ui/controls';
export type LocalStatus = { owner: string | null; method: 'hello' | 'pin' | null; exists: boolean };
export function LocalGate({
  status,
  onOpen,
}: {
  status: LocalStatus;
  onOpen: (owner: string, key: CryptoKey) => void;
}) {
  const [pin, setPin] = useState(''),
    [confirmation, setConfirmation] = useState(''),
    [method, setMethod] = useState<'hello' | 'pin'>('pin'),
    [hello, setHello] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    void native<boolean>('hello_available')
      .then((value) => {
        setHello(value);
        setMethod(value ? 'hello' : 'pin');
      })
      .catch(() => setHello(false));
  }, []);
  async function finish(owner: string, master: string) {
    const bytes = unbase64(master);
    try {
      onOpen(owner, await importKey(bytes));
    } finally {
      bytes.fill(0);
    }
  }
  async function run(restore = false) {
    enableLockAudio();
    setBusy(true);
    setError('');
    try {
      if (!status.exists) {
        if (method === 'pin' && (!/^\d{6,12}$/.test(pin) || pin !== confirmation))
          throw new Error('Enter matching 6–12 digit PINs.');
        const result = await native<{ owner: string; master: string }>(
          restore ? 'local_restore_backup' : 'local_create',
          { method, pin: method === 'pin' ? pin : null },
        );
        await finish(result.owner, result.master);
      } else
        await finish(
          status.owner!,
          await native<string>('local_unlock', {
            method: status.method,
            pin: status.method === 'pin' ? pin : null,
          }),
        );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to open your vault.');
    } finally {
      setBusy(false);
      setPin('');
      setConfirmation('');
    }
  }
  return (
    <AuthFrame>
      <span className="auth-glyph">
        <LockKeyhole size={26} />
      </span>
      <span className="eyebrow">PRIVATE · LOCAL · YOURS</span>
      <h2>{status.exists ? 'Welcome back.' : 'Create your private vault.'}</h2>
      <p className="muted">
        {status.exists
          ? 'Unlock with your PIN or Windows Hello.'
          : 'Choose how to unlock, then save your recovery key.'}
      </p>
      <form
        className="form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        {!status.exists && (
          <Field label="Unlock with">
            <Select value={method} onChange={(e) => setMethod(e.target.value as 'hello' | 'pin')}>
              {hello && <option value="hello">Windows Hello</option>}
              <option value="pin">Vault PIN</option>
            </Select>
          </Field>
        )}
        {(!status.exists ? method === 'pin' : status.method === 'pin') && (
          <Field label="Vault PIN">
            <Input
              autoFocus
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              maxLength={12}
              autoComplete="off"
              required
            />
          </Field>
        )}
        {!status.exists && method === 'pin' && (
          <Field label="Confirm PIN">
            <Input
              type="password"
              inputMode="numeric"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value.replace(/\D/g, ''))}
              maxLength={12}
              autoComplete="off"
              required
            />
          </Field>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <Button disabled={busy}>
          {busy ? (
            <Spinner />
          ) : status.method === 'hello' ? (
            <Fingerprint size={17} />
          ) : (
            <ArrowRight size={17} />
          )}
          {!status.exists
            ? 'Save key and continue'
            : status.method === 'hello'
              ? 'Unlock with Windows Hello'
              : 'Unlock vault'}
        </Button>
        {!status.exists && (
          <Button type="button" variant="secondary" disabled={busy} onClick={() => void run(true)}>
            <FolderOpen size={16} />
            Restore a backup
          </Button>
        )}
        {status.exists && (
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError('');
              try {
                await finish(status.owner!, await native<string>('local_recovery_unlock'));
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Unable to read the recovery key.');
              } finally {
                setBusy(false);
              }
            }}
          >
            <KeyRound size={16} />
            Use recovery key
          </Button>
        )}
        {!status.exists && (
          <p className="hint">
            Keep the recovery key somewhere safe. You’ll need it if this Windows account or device
            is lost.
          </p>
        )}
      </form>
    </AuthFrame>
  );
}
