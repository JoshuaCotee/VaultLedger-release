'use client';
import { useState } from 'react';
import { FolderOpen, HardDrive, ShieldCheck } from 'lucide-react';
import { native, type StorageLocationInfo } from '@/lib/desktop/native';
import { AuthFrame } from '../auth/auth-frame';
import { Button } from '../ui/button';
import { Spinner } from '../ui/controls';
export function StorageSetup({
  info,
  onReady,
}: {
  info: StorageLocationInfo;
  onReady: (info: StorageLocationInfo) => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function choose(
    command: 'storage_choose_folder' | 'storage_initialize_default' | 'storage_retry',
  ) {
    setBusy(true);
    setError('');
    try {
      const next = await native<StorageLocationInfo | null>(command);
      if (next) onReady(next);
    } catch (e) {
      setError(typeof e === 'string' ? e : 'Unable to open the selected folder.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthFrame>
      <span className="auth-glyph">
        <HardDrive size={26} />
      </span>
      <span className="eyebrow">SET UP THIS WINDOWS DEVICE</span>
      <h2>
        {info.configured ? 'Reconnect your encrypted folder.' : 'Where should your vault live?'}
      </h2>
      <p className="muted">
        {info.configured
          ? 'Your chosen drive or folder is unavailable. Reconnect it, then retry to open your existing records.'
          : 'Choose a drive or folder for your encrypted records.'}
      </p>
      <div className="storage-location-preview">
        <HardDrive size={19} />
        <div>
          <span>{info.configured ? 'Your saved data folder' : 'Windows default folder'}</span>
          <code>{info.directory.replace(/^\\\\\?\\/, '')}</code>
        </div>
      </div>
      <div className="form-stack">
        {info.configured ? (
          <Button disabled={busy} onClick={() => void choose('storage_retry')}>
            {busy ? <Spinner /> : <FolderOpen size={17} />}Retry saved folder
          </Button>
        ) : (
          <>
            <Button disabled={busy} onClick={() => void choose('storage_choose_folder')}>
              {busy ? <Spinner /> : <FolderOpen size={17} />}Choose a drive or folder
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void choose('storage_initialize_default')}
            >
              Use Windows default
            </Button>
          </>
        )}
        {(error || info.error) && (
          <p className="error" role="alert">
            {error || info.error}
          </p>
        )}
        <p className="hint">
          {info.configured
            ? 'No replacement vault has been created. Your encrypted files remain in their saved location.'
            : 'Creates a “VaultLedger Data” folder. Keep this drive connected while using the app.'}
        </p>
        <p className="storage-privacy-note">
          <ShieldCheck size={16} /> Your data stays encrypted wherever you store it.
        </p>
      </div>
    </AuthFrame>
  );
}
