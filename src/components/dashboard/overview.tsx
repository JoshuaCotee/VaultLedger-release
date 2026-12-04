'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Plus, Landmark } from 'lucide-react';
import { useVault } from '@/components/vault/context';
import { PageHeader, MonthPicker } from '../layout/page';
import { Button } from '../ui/button';
import { Empty } from '../ui/controls';
import { TransactionForm } from '../transactions/transaction-form';
import { PrivateTransactionTable } from '../transactions/transaction-table';
import { OverviewSummary } from './summary';
import { AccountCard } from '../accounts/account-card';
import { today } from '@/lib/utils';
export function Overview() {
  const v = useVault(),
    [month, setMonth] = useState(today().slice(0, 7)),
    [add, setAdd] = useState(false);
  const active = v.accounts.filter((a) => !a.archived),
    ids = new Set(active.map((a) => a.id)),
    entries = v.transactions.filter((t) => ids.has(t.accountId));
  return (
    <>
      <PageHeader
        eyebrow={
          v.preferences
            ? `WELCOME BACK, ${v.preferences.name.toUpperCase()}`
            : 'YOUR FINANCIAL WORKSPACE'
        }
        title="Overview"
        actions={
          <Button onClick={() => setAdd(true)} disabled={!active.length}>
            <Plus size={17} /> Add transaction
          </Button>
        }
      />
      <div className="section-heading">
        <h2>Your balance at a glance</h2>
        <MonthPicker value={month} onChange={setMonth} />
      </div>
      <OverviewSummary accounts={active} transactions={entries} month={month} />
      <div className="section-heading">
        <div>
          <h2>
            Accounts <span className="count">{active.length}</span>
          </h2>
        </div>
        <Button asChild variant="secondary" size="small">
          <Link href="/accounts">Manage accounts</Link>
        </Button>
      </div>
      {active.length ? (
        <div className="accounts-grid">
          {active.map((a) => (
            <AccountCard
              key={a.id}
              account={a}
              transactions={entries.filter((t) => t.accountId === a.id)}
            />
          ))}
        </div>
      ) : (
        <div className="card">
          <Empty
            icon={Landmark}
            title="Your accounts belong here"
            description="Create a profile to start your first encrypted ledger."
          >
            <Button asChild>
              <Link href="/accounts">Manage accounts</Link>
            </Button>
          </Empty>
        </div>
      )}
      <section className="card">
        <header className="card-header">
          <div>
            <h2>Recent activity</h2>
            <p className="muted">Transactions for the selected month, across active accounts.</p>
          </div>
          <Link href="/transactions" className="text-link">
            View all transactions
          </Link>
        </header>
        <PrivateTransactionTable rows={entries.filter((t) => t.date.startsWith(month))} />
      </section>
      <TransactionForm open={add} onOpenChange={setAdd} />
    </>
  );
}
