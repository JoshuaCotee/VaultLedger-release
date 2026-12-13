import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { ThemeProvider } from '../../src/components/theme-provider';
import { AppShell } from '../../src/components/layout/app-shell';
import { LocalVaultProvider } from '../../src/components/vault/local-provider';
import { LocalGate, type LocalStatus } from '../../src/components/vault/local-gate';
import { Overview } from '../../src/components/dashboard/overview';
import { AccountsView } from '../../src/components/accounts/accounts-view';
import { AccountDetail } from '../../src/components/accounts/account-detail';
import { TransactionsView } from '../../src/components/transactions/transactions-view';
import { ReportsView } from '../../src/components/reports/reports-view';
import { LocalSettings } from '../../src/components/settings/local-settings';
import { LocalSharing } from '../../src/components/sharing/local-sharing';
import { StorageSetup } from '../../src/components/desktop/storage-setup';
import { AuthFrame } from '../../src/components/auth/auth-frame';
import { Spinner } from '../../src/components/ui/controls';
import { Button } from '../../src/components/ui/button';
import { isMacOS, native, type StorageLocationInfo } from '../../src/lib/desktop/native';
import '@fontsource-variable/geist';
import '@fontsource/instrument-serif/latin-400.css';
import '../../src/app/globals.css';
import './native.css';
import { TitleBar } from './title-bar';
function AccountRoute() {
  const { id } = useParams();
  return <AccountDetail id={id || ''} />;
}
function Workspace() {
  const [status, setStatus] = useState<LocalStatus>(),
    [key, setKey] = useState<CryptoKey | null>(null),
    [owner, setOwner] = useState(''),
    [relocked, setRelocked] = useState(false),
    [error, setError] = useState('');
  const read = useCallback(async () => {
    try {
      setStatus(await native<LocalStatus>('local_status'));
    } catch {
      setError('Unable to open your local vault.');
    }
  }, []);
  useEffect(() => {
    void Promise.resolve().then(read);
  }, [read]);
  const lock = useCallback(() => {
    setKey(null);
    setRelocked(true);
    setStatus(undefined);
    void read();
  }, [read]);
  if (error)
    return (
      <AuthFrame>
        <p className="error">{error}</p>
        <Button
          onClick={() => {
            setError('');
            void read();
          }}
        >
          Retry
        </Button>
      </AuthFrame>
    );
  if (!status)
    return (
      <AuthFrame>
        <div className="loading-panel">
          <Spinner />
          Opening vault…
        </div>
      </AuthFrame>
    );
  if (!key)
    return (
      <LocalGate
        status={status}
        relocked={relocked}
        onOpen={(id, value) => {
          setOwner(id);
          setKey(value);
        }}
      />
    );
  return (
    <LocalVaultProvider owner={owner} vaultKey={key} onLock={lock}>
      <AppShell>
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/accounts" element={<AccountsView />} />
          <Route path="/accounts/:id" element={<AccountRoute />} />
          <Route path="/transactions" element={<TransactionsView />} />
          <Route path="/reports" element={<ReportsView />} />
          <Route path="/settings" element={<LocalSettings />} />
          <Route path="/sharing" element={<LocalSharing />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </LocalVaultProvider>
  );
}
function Application() {
  const [location, setLocation] = useState<StorageLocationInfo>(),
    [error, setError] = useState('');
  const read = useCallback(async () => {
    try {
      setLocation(await native<StorageLocationInfo>('storage_location_info'));
    } catch {
      setError('Unable to open your data folder.');
    }
  }, []);
  useEffect(() => {
    void Promise.resolve().then(read);
  }, [read]);
  useEffect(() => {
    const click = (event: MouseEvent) => {
      const anchor = (event.target as Element)?.closest('a');
      const href = anchor?.getAttribute('href');
      if (!href?.startsWith('https://')) return;
      event.preventDefault();
      const url = new URL(href);
      if (
        !(url.hostname === 'cash.app' && url.pathname === '/$payJoshuaC') &&
        !(
          url.hostname === 'github.com' &&
          url.pathname.startsWith('/JoshuaCotee/VaultLedger-release/releases/')
        ) &&
        !(url.hostname === 'joshuacote.net' && url.pathname === '/')
      )
        return;
      void import('@tauri-apps/plugin-opener').then(({ openUrl }) => openUrl(href));
    };
    document.addEventListener('click', click, true);
    return () => document.removeEventListener('click', click, true);
  }, []);
  if (!location)
    return (
      <AuthFrame>
        <div className="loading-panel">
          {error ? (
            <>
              <p className="error">{error}</p>
              <Button onClick={() => void read()}>Retry</Button>
            </>
          ) : (
            <>
              <Spinner />
              Opening storage…
            </>
          )}
        </div>
      </AuthFrame>
    );
  if (!location.ready) return <StorageSetup info={location} onReady={setLocation} />;
  return <Workspace />;
}
createRoot(document.getElementById('root')!).render(
  <ThemeProvider nonce="">
    <HashRouter>
      {!isMacOS && <TitleBar />}
      <Application />
    </HashRouter>
  </ThemeProvider>,
);
