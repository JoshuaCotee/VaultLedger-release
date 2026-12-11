'use client';
import { useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { useVault } from '@/components/vault/context';
import { PageHeader } from '../layout/page';
import { PersonSwitch, usePersonView } from '../layout/person-view';
import { entryFor, hasMoneyIn } from '@/lib/ledger/people';
import { Button } from '../ui/button';
import { Field, Input, Select } from '../ui/controls';
import { PrivateTransactionTable } from './transaction-table';
import { TransactionForm } from './transaction-form';
import { BatchForm } from './batch-form';
import { CsvDialog } from './csv-dialog';
import { onSearch, takeSearch } from '@/lib/search-handoff';
export function TransactionsView() {
  const v = useVault(),
    [add, setAdd] = useState(false),
    [batch, setBatch] = useState(false),
    [csv, setCsv] = useState(false),
    [search, setSearch] = useState(takeSearch),
    [account, setAccount] = useState('all'),
    [type, setType] = useState('all'),
    [from, setFrom] = useState(''),
    [to, setTo] = useState('');
  useEffect(() => onSearch(setSearch), []);
  const { person } = usePersonView(),
    shown = v.accounts.filter((a) => hasMoneyIn(a, v.transactions, person)),
    shownIds = new Set(shown.map((a) => a.id));
  const picked = shownIds.has(account) ? account : 'all';
  const rows = v.transactions.filter(
    (t) =>
      shownIds.has(t.accountId) &&
      entryFor(
        t,
        v.accounts.find((a) => a.id === t.accountId),
        person,
      ) &&
      (picked === 'all' || t.accountId === picked) &&
      (type === 'all' ||
        (type === 'pending'
          ? t.status === 'pending'
          : t.type === type && t.status !== 'pending')) &&
      (!from || t.date >= from) &&
      (!to || t.date <= to) &&
      `${t.description} ${t.reference} ${t.notes} ${t.date} ${v.accounts.find((a) => a.id === t.accountId)?.name || ''}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <>
      <PageHeader
        title="All entries"
        description="Everything you received, paid, or still expect to."
        aside={<PersonSwitch />}
        actions={
          <>
            <Button variant="secondary" onClick={() => setCsv(true)}>
              CSV import / export
            </Button>
            <Button
              variant="secondary"
              onClick={() => setBatch(true)}
              disabled={!v.accounts.some((a) => !a.archived)}
            >
              Bulk entry
            </Button>
            <Button onClick={() => setAdd(true)} disabled={!v.accounts.some((a) => !a.archived)}>
              <Plus size={17} /> Add transaction
            </Button>
          </>
        }
      />
      <section className="card">
        <div className="filter-panel">
          <div className="input-icon search-wide">
            <Search size={17} />
            <Input
              aria-label="Search transactions"
              placeholder="Search descriptions, references, notes or accounts…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="filter-grid">
            <Field label="Account">
              <Select value={picked} onChange={(e) => setAccount(e.target.value)}>
                <option value="all">All accounts</option>
                {shown.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.archived ? ' (archived)' : ''}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Show">
              <Select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="all">All types</option>
                <option value="credit">Received</option>
                <option value="debit">Paid</option>
                <option value="pending">Still to come</option>
                <option value="adjustment">Adjustments</option>
              </Select>
            </Field>
            <Field label="From date">
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field label="To date">
              <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
            </Field>
            <Button
              variant="ghost"
              size="small"
              onClick={() => {
                setSearch('');
                setAccount('all');
                setType('all');
                setFrom('');
                setTo('');
              }}
            >
              Clear filters
            </Button>
          </div>
        </div>
        <PrivateTransactionTable rows={rows} />
      </section>
      <TransactionForm open={add} onOpenChange={setAdd} />
      <BatchForm open={batch} onOpenChange={setBatch} />
      {csv && <CsvDialog onClose={() => setCsv(false)} />}
    </>
  );
}
