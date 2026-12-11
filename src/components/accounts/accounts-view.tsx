'use client';
import { useState } from 'react';
import { Plus, Search, Landmark } from 'lucide-react';
import { useVault } from '@/components/vault/context';
import { PageHeader } from '../layout/page';
import { PersonSwitch, usePersonView } from '../layout/person-view';
import { hasMoneyIn } from '@/lib/ledger/people';
import { Button } from '../ui/button';
import { Empty, Input, Select } from '../ui/controls';
import { AccountCard } from './account-card';
import { AccountForm } from './account-form';
import { providerName } from '@/lib/ledger/providers';
export function AccountsView() {
  const v = useVault(),
    [add, setAdd] = useState(false),
    [query, setQuery] = useState(''),
    [status, setStatus] = useState('active'),
    { person } = usePersonView();
  const filtered = v.accounts.filter(
    (a) =>
      a.archived === (status === 'archived') &&
      hasMoneyIn(a, v.transactions, person) &&
      `${a.name} ${a.bank.name} ${providerName(a.provider)} ${a.provider?.handle || ''}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <>
      <PageHeader
        title="Accounts"
        aside={<PersonSwitch />}
        actions={
          <Button onClick={() => setAdd(true)}>
            <Plus size={17} /> Create account
          </Button>
        }
      />
      <div className="filter-bar">
        <div className="input-icon">
          <Search size={17} />
          <Input
            aria-label="Search accounts"
            placeholder="Search your accounts…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Select
          aria-label="Account status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="active">Active accounts</option>
          <option value="archived">Archived accounts</option>
        </Select>
        <span className="muted">
          {filtered.length} account{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>
      {filtered.length ? (
        <div className="accounts-grid">
          {filtered.map((a) => (
            <AccountCard
              key={a.id}
              account={a}
              transactions={v.transactions.filter((t) => t.accountId === a.id)}
            />
          ))}
        </div>
      ) : (
        <div className="card">
          <Empty
            icon={Landmark}
            title="No accounts found"
            description={
              status === 'archived'
                ? 'Archived accounts appear here.'
                : 'Create an account or try a different search.'
            }
          />
        </div>
      )}
      <AccountForm open={add} onOpenChange={setAdd} />
    </>
  );
}
