'use client';
import { useState } from 'react';
import Link from 'next/link';
import { EntryIcon } from '../transactions/entry-icon';
import { ChevronDown, ChevronUp, ReceiptText } from 'lucide-react';
import { ProviderMark } from './provider-mark';
import { providerName } from '@/lib/ledger/providers';
import type { Account, Transaction } from '@/lib/ledger/model';
import { balance, displayMoney, ordered } from '@/lib/ledger/calculate';
import { entryLabel, isIncoming } from '@/lib/ledger/labels';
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
              {account.person ? ` · ${account.person}'s money` : ''}
            </span>
          </div>
          <Badge>{account.currency}</Badge>
        </div>
        <span className="account-balance-label">Current balance</span>
        <strong className="account-balance">
          {displayMoney(balance(account, transactions), account.currency)}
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
                <EntryIcon entry={t} size={14} />
                <div>
                  <strong>{t.description}</strong>
                  <span>
                    {dateLabel(t.date)} · {entryLabel(t)}
                  </span>
                </div>
                <strong
                  className={`money ${isIncoming(t) ? 'credit-text' : 'debit-text'}${t.status === 'pending' ? ' pending-text' : ''}`}
                >
                  {isIncoming(t) ? '+' : '−'}
                  {displayMoney(
                    BigInt(t.amount) < 0n ? -BigInt(t.amount) : t.amount,
                    account.currency,
                  )}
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
