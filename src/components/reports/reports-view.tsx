'use client';
import { useState } from 'react';
import { ChartNoAxesCombined } from 'lucide-react';
import { useVault } from '@/components/vault/context';
import { PageHeader, MonthPicker } from '../layout/page';
import { Select, Empty } from '../ui/controls';
import { ReportSummary } from '../dashboard/summary';
import { PrivateTransactionTable } from '../transactions/transaction-table';
import { monthRange, report } from '@/lib/ledger/calculate';
import { monthLabel, today } from '@/lib/utils';
export function ReportsView() {
  const v = useVault(),
    [id, setId] = useState(v.accounts[0]?.id || ''),
    [month, setMonth] = useState(today().slice(0, 7)),
    account = v.accounts.find((a) => a.id === id),
    range = monthRange(month),
    r = account
      ? report(
          account,
          v.transactions.filter((t) => t.accountId === id),
          range.from,
          range.to,
        )
      : null;
  return (
    <>
      <PageHeader title="Monthly reports" />
      <div className="report-controls">
        <Select aria-label="Report account" value={id} onChange={(e) => setId(e.target.value)}>
          {v.accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.person ? `${a.person}: ` : ''}
              {a.name}
              {a.archived ? ' (archived)' : ''} · {a.currency}
            </option>
          ))}
        </Select>
        <MonthPicker value={month} onChange={setMonth} />
      </div>
      {account && r ? (
        <>
          <div className="section-heading">
            <div>
              <h2>{account.name}</h2>
              <p className="muted">
                {monthLabel(month)} · {r.transactions.length} transaction
                {r.transactions.length !== 1 ? 's' : ''}
              </p>
            </div>
          </div>
          <ReportSummary {...r} currency={account.currency} />
          <section className="card">
            <header className="card-header">
              <div>
                <h2>Monthly statement</h2>
                <p className="muted">
                  Running balances include every earlier entry in this account.
                </p>
              </div>
            </header>
            <PrivateTransactionTable rows={r.transactions} showBalance />
          </section>
        </>
      ) : (
        <div className="card">
          <Empty
            icon={ChartNoAxesCombined}
            title="Your reports start with an account"
            description="Add an account to see reports."
          />
        </div>
      )}
    </>
  );
}
