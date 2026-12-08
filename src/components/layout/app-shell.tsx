'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import {
  LayoutDashboard,
  Landmark,
  ArrowLeftRight,
  ChartNoAxesCombined,
  FileLock2,
  Settings,
  LockKeyhole,
  Sun,
  Moon,
  Menu,
  Coffee,
} from 'lucide-react';
import { Logo } from '../auth/auth-frame';
import { Button } from '../ui/button';
import { Confirm, Drawer } from '../ui/controls';
import { useVault } from '../vault/context';
import { SupportModal, DeveloperButton } from '../support/support-modal';
import { AccountIcon } from '../accounts/account-card';
import { balance, displayMoney } from '@/lib/ledger/calculate';
const navigation = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/accounts', label: 'Accounts', icon: Landmark },
  { href: '/transactions', label: 'All entries', icon: ArrowLeftRight },
  { href: '/reports', label: 'Monthly reports', icon: ChartNoAxesCombined },
  { href: '/sharing', label: 'Share files', icon: FileLock2 },
  { href: '/settings', label: 'Settings', icon: Settings },
];
export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    vault = useVault(),
    { resolvedTheme, setTheme } = useTheme();
  const [mobile, setMobile] = useState(false),
    [supportOpen, setSupportOpen] = useState(false);
  const openSupport = () => {
    setMobile(false);
    setSupportOpen(true);
  };
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [path]);
  const active = navigation.find((n) => (n.href === '/' ? path === '/' : path.startsWith(n.href)));
  const accounts = vault.accounts.filter((a) => !a.archived);
  const accountList = accounts.length ? (
    <div className="nav-accounts">
      <div className="nav-heading">ACCOUNTS</div>
      {accounts.slice(0, 6).map((a) => (
        <Link
          key={a.id}
          href={`/accounts/${a.id}`}
          onClick={() => setMobile(false)}
          className={path === `/accounts/${a.id}` ? 'nav-account active' : 'nav-account'}
        >
          <AccountIcon account={a} />
          <span>
            <strong>{a.name}</strong>
            <span>
              {displayMoney(
                balance(
                  a,
                  vault.transactions.filter((t) => t.accountId === a.id),
                ),
                a.currency,
              )}
            </span>
          </span>
        </Link>
      ))}
    </div>
  ) : null;
  const nav = (
    <nav className="nav-list" aria-label="Main navigation">
      {navigation.map((n) => (
        <Link
          key={n.href}
          href={n.href}
          onClick={() => setMobile(false)}
          aria-current={active === n ? 'page' : undefined}
          className={active === n ? 'nav-link active' : 'nav-link'}
        >
          <n.icon size={19} />
          {n.label}
        </Link>
      ))}
    </nav>
  );
  const lock = (
    <Confirm
      title="Lock your vault?"
      description="Unlock again with your PIN or Windows Hello."
      actionLabel="Lock vault"
      tone="warning"
      onConfirm={async () => {
        vault.lock();
        setMobile(false);
      }}
    >
      <Button variant="warning" size="small" aria-label="Lock vault" disabled={vault.working}>
        <LockKeyhole size={15} />
        <span>Lock vault</span>
      </Button>
    </Confirm>
  );
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <aside className="sidebar">
        <Link href="/" className="sidebar-brand">
          <Logo />
        </Link>
        <div className="nav-heading">WORKSPACE</div>
        {nav}
        {accountList}
        <div className="sidebar-bottom">
          <div className="sidebar-support">
            <Button type="button" variant="donate" onClick={openSupport}>
              <Coffee size={17} />
              Buy me a coffee
            </Button>
            <DeveloperButton />
          </div>
          <div className="sidebar-identity">
            <span className="avatar">
              {vault.preferences?.name.slice(0, 2).toUpperCase() || 'VL'}
            </span>
            <div>
              <strong>{vault.preferences?.name || 'Your vault'}</strong>
              <span>Stored on this PC</span>
            </div>
          </div>
        </div>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <div className="breadcrumb">
            <Button
              className="mobile-only"
              variant="secondary"
              size="icon"
              aria-label="Open navigation"
              onClick={() => setMobile(true)}
            >
              <Menu size={21} />
            </Button>
            <span className="muted">Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>{active?.label || 'VaultLedger'}</strong>
          </div>
          <div className="toolbar">
            <Button
              variant="secondary"
              size="icon"
              aria-label="Toggle theme"
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
            >
              <Sun size={18} className="light-theme-icon" />
              <Moon size={18} className="dark-theme-icon" />
            </Button>
            {lock}
          </div>
        </header>
        <main id="main-content" className="page-content">
          {children}
        </main>
        <footer className="app-footer">
          <span>VaultLedger</span>
          <span>Private. Local. Yours.</span>
        </footer>
      </div>
      <Drawer open={mobile} onOpenChange={setMobile} title="VaultLedger">
        <div className="drawer-body">{nav}</div>
        <footer className="drawer-footer">
          <div className="sidebar-support">
            <Button type="button" variant="donate" onClick={openSupport}>
              <Coffee size={17} />
              Buy me a coffee
            </Button>
            <DeveloperButton />
          </div>
          {lock}
        </footer>
      </Drawer>
      <SupportModal open={supportOpen} onOpenChange={setSupportOpen} />
    </div>
  );
}
