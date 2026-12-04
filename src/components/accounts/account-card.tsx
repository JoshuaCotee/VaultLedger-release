'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronUp, ReceiptText } from 'lucide-react';
import { ProviderMark } from './provider-mark';
import { providerName } from '@/lib/ledger/providers';
import type { Account, Transaction } from '@/lib/ledger/model';
import { balance, formatMoney, ordered } from '@/lib/ledger/calculate';
import { dateLabel } from '@/lib/utils';
import { Badge } from '../ui/controls';
export function AccountIcon({
  account,
}: {
  account: Pick<Account, 'icon' | 'color' | 'provider'>;
}) {
  return (
    <span className={`account-icon color-${account.color}`}>
      <ProviderMark provider={account.provider} size={24} />
    </span>
  );
}
export function AccountCard({
  account,
  transactions,
}: {
  account: Account;
  transactions: Transaction[];
}) {
  const [expanded, setExpanded] = useState(true);
  const latest = ordered(transactions).reverse().slice(0, 15);
  return (
    <article className="account-card">
      <Link className="account-card-overview" href={`/accounts/${account.id}`}>
        <div className="account-card-heading">
          <AccountIcon account={account} />
          <div>
            <h3>{account.name}</h3>
            <span className="muted">
              {account.provider?.type === 'bank' || !account.provider
                ? account.bank.name || 'Bank'
                : providerName(account.provider)}
            </span>
          </div>
          <Badge>{account.currency}</Badge>
        </div>
        <span className="account-balance-label">Current balance</span>
        <strong className="account-balance">
          {formatMoney(balance(account, transactions), account.currency)}
        </strong>
        {account.archived && <Badge>Archived</Badge>}
      </Link>
      <button
        type="button"
        className="account-preview-toggle"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
      >
        <span>
          Recent transactions <span className="muted">({transactions.length})</span>
        </span>
        {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
      {expanded && (
        <div className="account-preview">
          {latest.length ? (
            latest.map((t) => (
              <div key={t.id} className="preview-row">
                <div>
                  <strong>{t.description}</strong>
                  <span>
                    {dateLabel(t.date)} · {t.type}
                  </span>
                </div>
                <strong className={t.type === 'credit' ? 'credit-text money' : 'money'}>
                  {t.type === 'debit' ? '−' : BigInt(t.amount) > 0n ? '+' : ''}
                  {formatMoney(t.amount, account.currency)}
                </strong>
              </div>
            ))
          ) : (
            <div className="account-no-activity">
              <ReceiptText size={18} />
              <span>No transactions yet</span>
            </div>
          )}
        </div>
      )}
      <Link href={`/accounts/${account.id}`} className="account-card-footer">
        Open account ledger
      </Link>
    </article>
  );
}
