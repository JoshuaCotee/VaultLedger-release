'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import {
  LayoutGrid,
  Landmark,
  AlignLeft,
  ChartNoAxesColumn,
  FileLock2,
  Settings,
  LockKeyhole,
  Sun,
  Moon,
  Menu,
  Coffee,
  Search,
} from 'lucide-react';
import { Button } from '../ui/button';
import { Confirm, Drawer } from '../ui/controls';
import { useVault } from '../vault/context';
import { SupportModal, DeveloperButton } from '../support/support-modal';
import { balance, displayMoney } from '@/lib/ledger/calculate';
import { handOffSearch } from '@/lib/search-handoff';
import { isMacOS } from '@/lib/desktop/native';
import { TopbarSlot } from './topbar-slot';
import { VaultMark } from '../brand/vault-mark';
import { PersonViewProvider } from './person-view';
import { AccountIcon } from '../accounts/account-card';
import { belongsTo, people, personColor, personOf, setSavedPeople } from '@/lib/ledger/people';
const navigation = [
  { href: '/', label: 'Overview', icon: LayoutGrid },
  { href: '/transactions', label: 'All entries', icon: AlignLeft },
  { href: '/accounts', label: 'Accounts', icon: Landmark },
  { href: '/reports', label: 'Monthly reports', icon: ChartNoAxesColumn },
  { href: '/sharing', label: 'Share files', icon: FileLock2 },
  { href: '/settings', label: 'Settings', icon: Settings },
];
export { VaultMark };
function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const text = words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '').slice(0, 2);
  return text.toUpperCase() || 'VL';
}
function WorkspaceSearch() {
  const router = useRouter(),
    input = useRef<HTMLInputElement>(null),
    [query, setQuery] = useState('');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <form
      className="workspace-search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        handOffSearch(query.trim());
        router.push('/transactions');
        setQuery('');
        input.current?.blur();
      }}
    >
      <Search size={16} aria-hidden="true" />
      <input
        ref={input}
        type="search"
        aria-label="Search entries"
        placeholder="Search entries, people or accounts"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.currentTarget.blur();
        }}
      />
      <kbd>{isMacOS ? '⌘ K' : 'Ctrl K'}</kbd>
    </form>
  );
}
export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    vault = useVault(),
    { resolvedTheme, setTheme } = useTheme();
  const [mobile, setMobile] = useState(false),
    [supportOpen, setSupportOpen] = useState(false),
    [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const openSupport = () => {
    setMobile(false);
    setSupportOpen(true);
  };
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [path]);
  const active = navigation.find((n) => (n.href === '/' ? path === '/' : path.startsWith(n.href)));
  // Saved people and their colours, read by every list below.
  setSavedPeople(vault.preferences?.people);
  const accounts = vault.accounts.filter((a) => !a.archived);
  const name = vault.preferences?.name.trim() || '';
  const toggleTheme = () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  const others = people(accounts),
    groups: [string, string, typeof accounts][] = others.length
      ? [
          [
            '',
            name ? `${name.split(/\s+/)[0]} (you)` : 'Yours',
            accounts.filter((a) => !personOf(a)),
          ],
          ...others.map((p): [string, string, typeof accounts] => [
            p,
            p,
            accounts.filter((a) => belongsTo(a, p)),
          ]),
        ]
      : [['', 'Accounts', accounts]];
  const accountList = accounts.length ? (
    <div className="nav-accounts">
      {groups
        .filter(([, , list]) => list.length)
        .map(([key, heading, list]) => (
          <div className="nav-group" key={key || '*'}>
            <div className="nav-heading">
              {key && (
                <i
                  className="person-dot"
                  style={{ background: personColor(key) }}
                  aria-hidden="true"
                />
              )}
              {heading}
            </div>
            {list.slice(0, 6).map((a) => (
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
          <n.icon size={17} strokeWidth={1.8} />
          {n.label}
        </Link>
      ))}
    </nav>
  );
  const lock = (trigger: React.ReactNode) => (
    <Confirm
      title="Lock your vault?"
      description="You can unlock it again any time."
      actionLabel="Lock vault"
      tone="warning"
      onConfirm={async () => {
        vault.lock();
        setMobile(false);
      }}
    >
      {trigger}
    </Confirm>
  );
  const themeIcons = (
    <>
      <Sun size={16} className="light-theme-icon" />
      <Moon size={16} className="dark-theme-icon" />
    </>
  );
  return (
    <PersonViewProvider>
      <div className="app-shell">
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <aside className="sidebar">
          <Link href="/" className="sidebar-brand">
            <VaultMark />
            <span>VaultLedger</span>
          </Link>
          <div className="sidebar-scroll">
            <div className="nav-group">
              <div className="nav-heading">Workspace</div>
              {nav}
            </div>
            {accountList}
          </div>
          <div className="sidebar-bottom">
            <div className="sidebar-support">
              <Button type="button" variant="ghost" size="small" onClick={openSupport}>
                <Coffee size={15} />
                Buy me a coffee
              </Button>
              <DeveloperButton className="button-small" />
            </div>
            <div className="sidebar-identity">
              <span className="avatar">{name ? initials(name) : 'VL'}</span>
              <div>
                <strong>{name || 'Your vault'}</strong>
                <span>{isMacOS ? 'Stored on this Mac' : 'Stored on this PC'}</span>
              </div>
              {lock(
                <button
                  type="button"
                  className="identity-action"
                  aria-label="Lock vault"
                  title="Lock vault"
                  disabled={vault.working}
                >
                  <LockKeyhole size={16} />
                </button>,
              )}
            </div>
          </div>
        </aside>
        <div className="app-main">
          <div className="workspace">
            <header className="topbar">
              <Button
                className="mobile-only"
                variant="secondary"
                size="icon"
                aria-label="Open navigation"
                onClick={() => setMobile(true)}
              >
                <Menu size={20} />
              </Button>
              <WorkspaceSearch />
              <div className="topbar-actions" ref={setSlot} />
            </header>
            <TopbarSlot.Provider value={slot}>
              <main id="main-content" className="page-content">
                {children}
              </main>
            </TopbarSlot.Provider>
          </div>
        </div>
        <Drawer open={mobile} onOpenChange={setMobile} title="VaultLedger">
          <div className="drawer-body">
            {nav}
            {accountList}
          </div>
          <footer className="drawer-footer">
            <div className="sidebar-support">
              <Button type="button" variant="ghost" size="small" onClick={openSupport}>
                <Coffee size={15} />
                Buy me a coffee
              </Button>
              <DeveloperButton className="button-small" />
            </div>
            <div className="drawer-actions">
              <Button variant="secondary" size="small" onClick={toggleTheme}>
                {themeIcons}
                <span>Light or dark</span>
              </Button>
              {lock(
                <Button variant="secondary" size="small" disabled={vault.working}>
                  <LockKeyhole size={15} />
                  <span>Lock vault</span>
                </Button>,
              )}
            </div>
          </footer>
        </Drawer>
        <SupportModal open={supportOpen} onOpenChange={setSupportOpen} />
      </div>
    </PersonViewProvider>
  );
}
