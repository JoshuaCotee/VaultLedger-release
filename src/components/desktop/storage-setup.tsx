'use client';
import { useState } from 'react';
import { FolderOpen, HardDrive } from 'lucide-react';
import { isMacOS, native, type StorageLocationInfo } from '@/lib/desktop/native';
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
      setError(e instanceof Error ? e.message : 'Unable to open the selected folder.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthFrame step={info.configured ? undefined : 0}>
      <span className="auth-glyph">
        <HardDrive size={26} />
      </span>
      <h2>{info.configured ? 'Reconnect your folder' : 'Choose a folder'}</h2>
      <p className="muted">
        {info.configured
          ? 'Your vault folder is missing. Reconnect the drive, then retry.'
          : 'Your encrypted vault is saved here.'}
      </p>
      <div className="storage-location-preview">
        <HardDrive size={19} />
        <div>
          <span>
            {info.configured
              ? 'Your saved data folder'
              : isMacOS
                ? 'Default folder on this Mac'
                : 'Windows default folder'}
          </span>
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
              {isMacOS ? 'Use default folder' : 'Use Windows default'}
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
            ? 'Nothing has been changed or replaced.'
            : 'Keep this drive connected while you use the app.'}
        </p>
      </div>
    </AuthFrame>
  );
}
