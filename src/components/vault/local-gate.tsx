'use client';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Check, Fingerprint, ScanFace, KeyRound, ArrowRight, FolderOpen } from 'lucide-react';
import { isMacOS, native } from '@/lib/desktop/native';
import { importKey, unbase64 } from '@/lib/encryption/crypto';
import { enableLockAudio } from '@/hooks/use-vault-lock';
import { AuthFrame } from '../auth/auth-frame';
import { VaultMark } from '../brand/vault-mark';
import { Button } from '../ui/button';
import { Field, Select, Spinner } from '../ui/controls';
import { FallbackToggle, PinField, validPin } from './pin-field';
const biometricOfferSeen = 'vaultledger.biometricOfferSeen';
function rememberBiometricChoice() {
  try {
    localStorage.setItem(biometricOfferSeen, '1');
  } catch {
    // A full WebView cache must never block vault access.
  }
}
type Method = 'hello' | 'pin' | 'biometric';
export type LocalStatus = {
  owner: string | null;
  method: Method | null;
  exists: boolean;
  biometry?: 'Touch ID' | 'Face ID' | null;
  fallbackPin?: boolean;
};
export function LocalGate({
  status,
  relocked,
  onOpen,
}: {
  status: LocalStatus;
  relocked: boolean;
  onOpen: (owner: string, key: CryptoKey) => void;
}) {
  const [pin, setPin] = useState(''),
    [confirmation, setConfirmation] = useState(''),
    [fallback, setFallback] = useState(false),
    [restoring, setRestoring] = useState(false),
    [backupPin, setBackupPin] = useState(''),
    [choice, setMethod] = useState<Method>(status.biometry ? 'biometric' : 'pin'),
    [offer, setOffer] = useState<'intro' | 'confirm' | null>(() =>
      status.method === 'pin' && status.biometry && !localStorage.getItem(biometricOfferSeen)
        ? 'intro'
        : null,
    ),
    [hello, setHello] = useState(false),
    [busy, setBusy] = useState(false),
    [verifying, setVerifying] = useState(false),
    [error, setError] = useState('');
  const method = status.method || choice;
  const biometric = method === 'biometric';
  const biometricLogin = biometric && status.exists;
  const usePin = method === 'pin' || (biometric && (status.exists ? status.fallbackPin : fallback));
  const biometricPrompt = biometric && !(status.exists && usePin);
  const attempted = useRef(false);
  const deviceName = status.biometry || 'biometrics';
  const DeviceIcon = status.biometry === 'Face ID' ? ScanFace : Fingerprint;
  useEffect(() => {
    if (isMacOS) return;
    void native<boolean>('hello_available')
      .then((value) => {
        setHello(value);
        setMethod(value ? 'hello' : 'pin');
      })
      .catch(() => setHello(false));
  }, []);
  // A system sheet can blur and refocus the WebView. Prompt at most once
  // per lock screen, and never interrupt PIN entry or recovery.
  const tryAutomaticUnlock = useEffectEvent(() => {
    if (attempted.current || busy || pin || document.hidden || !document.hasFocus()) return;
    void run(true);
  });
  useEffect(() => {
    if (!biometricLogin || !status.biometry) return;
    let waitingForReturn = relocked && !document.hidden && document.hasFocus();
    const background = () => {
      waitingForReturn = false;
    };
    const foreground = () => {
      if (document.hidden) background();
      else if (!waitingForReturn) tryAutomaticUnlock();
    };
    window.addEventListener('blur', background);
    window.addEventListener('focus', foreground);
    document.addEventListener('visibilitychange', foreground);
    // A manual lock must stay locked until a return to the app or a user action.
    const frame = relocked ? undefined : requestAnimationFrame(foreground);
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      window.removeEventListener('blur', background);
      window.removeEventListener('focus', foreground);
      document.removeEventListener('visibilitychange', foreground);
    };
  }, [biometricLogin, relocked, status.biometry]);
  function skipBiometrics() {
    resetPin();
    rememberBiometricChoice();
    setOffer(null);
  }
  function chooseMethod(next: Method) {
    if (next === method) return;
    resetPin();
    setFallback(false);
    setMethod(next);
  }
  function resetPin() {
    setPin('');
    setConfirmation('');
    setError('');
  }
  async function finish(owner: string, master: string) {
    const bytes = unbase64(master);
    try {
      if (status.biometry && (!status.exists || offer)) rememberBiometricChoice();
      onOpen(owner, await importKey(bytes));
    } finally {
      bytes.fill(0);
    }
  }
  async function run(tryBiometrics = false) {
    if (busy) return;
    attempted.current = true;
    const verify = biometricLogin && (tryBiometrics || !usePin);
    if (verify) setPin('');
    setVerifying(verify);
    enableLockAudio();
    setBusy(true);
    setError('');
    try {
      if (!status.exists) {
        if (usePin && (!validPin(pin) || pin !== confirmation))
          throw new Error('Enter matching 4–12 digit PINs.');
        if (restoring && backupPin && !validPin(backupPin))
          throw new Error('Enter a 4–12 digit backup PIN.');
        const result = await native<{ owner: string; master: string }>(
          restoring ? 'local_restore_backup' : 'local_create',
          { method, pin: usePin ? pin : null, ...(restoring && { backupPin: backupPin || null }) },
        );
        await finish(result.owner, result.master);
      } else {
        await finish(
          status.owner!,
          await native<string>('local_unlock', {
            method: verify
              ? 'biometric'
              : offer === 'confirm'
                ? 'pin_to_biometric'
                : usePin
                  ? 'pin'
                  : status.method,
            pin: usePin && !verify ? pin : null,
          }),
        );
      }
    } catch (e) {
      if (!(verify && usePin && e instanceof Error && e.message.includes('cancelled'))) {
        setError(e instanceof Error ? e.message : 'Unable to open your vault.');
      }
    } finally {
      setBusy(false);
      setVerifying(false);
      setPin('');
      setConfirmation('');
      setBackupPin('');
    }
  }
  function description() {
    if (offer === 'confirm')
      return `Enter your current vault PIN, then approve ${deviceName}. Your PIN will still work as a fallback.`;
    if (restoring)
      return 'Choose how to unlock this device, then select the .vlvault file and its recovery key.';
    if (!status.exists) {
      if (biometric)
        return `Use ${deviceName} on this Mac. You’ll approve the system prompt, then save your recovery key.`;
      return isMacOS ? 'Choose a 4–12 digit PIN for this Mac.' : 'Pick how you unlock it.';
    }
    if (verifying) return `Confirm with ${deviceName} in the macOS prompt.`;
    if (biometricPrompt)
      return status.biometry
        ? `Use ${deviceName} to open your vault.`
        : 'Biometrics are unavailable. Reconnect your sensor or use your recovery key.';
    if (biometric)
      return status.biometry
        ? `Use ${deviceName} or enter your fallback PIN.`
        : 'Biometrics are unavailable. Enter your fallback PIN.';
    return method === 'hello' ? 'Use Windows Hello.' : 'Enter your vault PIN.';
  }
  function action() {
    if (offer === 'confirm') return `Enable ${deviceName} and unlock`;
    if (restoring) return 'Choose backup file';
    if (verifying) return `Waiting for ${deviceName}…`;
    if (biometricLogin && !usePin) return `Try ${deviceName} again`;
    if (biometricPrompt) return `Continue with ${deviceName}`;
    if (!status.exists) return 'Save key and continue';
    return method === 'hello' ? 'Unlock with Windows Hello' : 'Unlock vault';
  }
  const ActionIcon = restoring
    ? FolderOpen
    : biometricPrompt || offer === 'confirm' || method === 'hello'
      ? DeviceIcon
      : ArrowRight;
  if (offer === 'intro') {
    return (
      <AuthFrame unlockLabel={deviceName}>
        <div className="biometry-glyph">
          <DeviceIcon size={30} aria-hidden />
        </div>
        <h2>Unlock with {deviceName}.</h2>
        <p className="muted">
          Open your vault with {deviceName} on this Mac. Keep your current PIN as a fallback.
        </p>
        <div className="form-stack">
          <Button type="button" onClick={() => setOffer('confirm')}>
            <DeviceIcon size={17} aria-hidden /> Set up {deviceName}
          </Button>
          <Button type="button" variant="secondary" onClick={skipBiometrics}>
            <KeyRound size={16} aria-hidden /> Keep using my PIN
          </Button>
          <p className="hint">You can change this later in Settings under Device unlock.</p>
        </div>
      </AuthFrame>
    );
  }
  return (
    <AuthFrame
      step={status.exists ? undefined : 1}
      unlockLabel={biometric || offer ? status.biometry || 'Biometric unlock' : 'Vault PIN'}
    >
      {offer ? (
        <div className="biometry-glyph">
          <DeviceIcon size={30} aria-hidden />
        </div>
      ) : (
        <VaultMark size={48} />
      )}
      <h2>
        {offer
          ? `Set up ${deviceName}.`
          : restoring
            ? 'Restore a backup.'
            : status.exists
              ? 'Welcome back.'
              : 'Create your private vault.'}
      </h2>
      <p className="muted">{description()}</p>
      <form
        key={offer || (restoring ? 'restore' : 'unlock')}
        className="form-stack vault-access"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        {restoring && (
          <PinField
            label="Backup PIN"
            value={backupPin}
            onChange={setBackupPin}
            optional
            autoFocus
            hint="Leave blank only for older backups made without a PIN."
          />
        )}
        {!status.exists && status.biometry && (
          <div className="field">
            <span className="field-label" id="unlock-method">
              Unlock with
            </span>
            <div className="unlock-choices" role="group" aria-labelledby="unlock-method">
              <button
                type="button"
                aria-pressed={biometric}
                disabled={busy}
                onClick={() => chooseMethod('biometric')}
              >
                <DeviceIcon size={19} aria-hidden />
                {deviceName}
                {biometric && <Check size={16} aria-hidden />}
              </button>
              <button
                type="button"
                aria-pressed={method === 'pin'}
                disabled={busy}
                onClick={() => chooseMethod('pin')}
              >
                <KeyRound size={18} aria-hidden />
                Vault PIN
                {method === 'pin' && <Check size={16} aria-hidden />}
              </button>
            </div>
          </div>
        )}
        {!status.exists && !isMacOS && (
          <Field label="Unlock with">
            <Select
              disabled={busy}
              value={method}
              onChange={(e) => chooseMethod(e.target.value as Method)}
            >
              {hello && <option value="hello">Windows Hello</option>}
              <option value="pin">Vault PIN</option>
            </Select>
          </Field>
        )}
        {biometric && !status.exists && (
          <FallbackToggle
            open={fallback}
            disabled={busy}
            onToggle={() => {
              resetPin();
              setFallback(!fallback);
            }}
            label={fallback ? 'Remove fallback PIN' : 'Add fallback PIN'}
          />
        )}
        {usePin && (
          <PinField
            key={verifying ? 'verifying' : method}
            label={biometric ? 'Fallback PIN' : 'Vault PIN'}
            value={pin}
            onChange={(value) => {
              if (biometricLogin) attempted.current = true;
              setPin(value);
            }}
            disabled={busy}
            autoFocus={!restoring}
            hint={
              status.exists
                ? undefined
                : biometric
                  ? 'Use 4–12 digits in case biometrics are unavailable.'
                  : 'Use 4–12 digits.'
            }
          />
        )}
        {!status.exists && usePin && (
          <PinField
            key={`confirm-${method}`}
            label={biometric ? 'Confirm fallback PIN' : 'Confirm PIN'}
            value={confirmation}
            onChange={setConfirmation}
          />
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {(!biometricLogin || status.biometry || usePin) && (
          <Button disabled={busy}>
            {busy ? <Spinner /> : <ActionIcon size={17} />}
            {action()}
          </Button>
        )}
        {biometricLogin && status.biometry && usePin && (
          <Button type="button" variant="ghost" disabled={busy} onClick={() => void run(true)}>
            <DeviceIcon size={17} />
            {relocked ? `Use ${deviceName}` : `Try ${deviceName} again`}
          </Button>
        )}
        {!status.exists && (
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => {
              resetPin();
              setBackupPin('');
              setRestoring(!restoring);
            }}
          >
            {!restoring && <FolderOpen size={16} />}
            {restoring ? 'Back to setup' : 'Restore a backup'}
          </Button>
        )}
        {offer === 'confirm' && (
          <Button type="button" variant="secondary" disabled={busy} onClick={skipBiometrics}>
            Keep using my PIN
          </Button>
        )}
        {status.exists && !offer && (
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={async () => {
              attempted.current = true;
              setBusy(true);
              resetPin();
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
        {!status.exists && !restoring && (
          <p className="hint">Keep the recovery key safe. You need it if you lose this device.</p>
        )}
      </form>
    </AuthFrame>
  );
}
