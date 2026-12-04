import { TrendingUp, TrendingDown, Wallet, Landmark } from 'lucide-react';
import type { Account, Transaction } from '@/lib/ledger/model';
import { balance, formatMoney, monthRange, report } from '@/lib/ledger/calculate';
export function OverviewSummary({
  accounts,
  transactions,
  month,
}: {
  accounts: Account[];
  transactions: Transaction[];
  month: string;
}) {
  const currencies = [...new Set(accounts.map((a) => a.currency))];
  const range = monthRange(month);
  return (
    <div className="summary-grid">
      {currencies.map((currency) => {
        const group = accounts.filter((a) => a.currency === currency);
        let total = 0n,
          credits = 0n,
          debits = 0n;
        for (const a of group) {
          const entries = transactions.filter((t) => t.accountId === a.id),
            r = report(a, entries, range.from, range.to);
          total += BigInt(balance(a, entries));
          credits += BigInt(r.credits);
          debits += BigInt(r.debits);
        }
        return (
          <section className="summary-card" key={currency}>
            <div className="summary-label">
              <span>
                Total balance <span className="muted">· {currency}</span>
              </span>
              <Wallet size={18} />
            </div>
            <strong className="summary-value">{formatMoney(total, currency)}</strong>
            <div className="summary-sub">
              <Landmark size={14} />
              {group.length} active account{group.length !== 1 ? 's' : ''}
            </div>
            <div className="summary-flow">
              <div>
                <span>
                  <TrendingUp size={15} /> Credits this month
                </span>
                <strong className="credit-text">{formatMoney(credits, currency)}</strong>
              </div>
              <div>
                <span>
                  <TrendingDown size={15} /> Debits this month
                </span>
                <strong>{formatMoney(debits, currency)}</strong>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
export function ReportSummary({
  opening,
  credits,
  debits,
  closing,
  currency,
}: {
  opening: string;
  credits: string;
  debits: string;
  closing: string;
  currency: string;
}) {
  return (
    <div className="report-summary">
      {[
        ['Opening balance', opening],
        ['Total credits', credits],
        ['Total debits', debits],
        ['Closing balance', closing],
      ].map(([label, value]) => (
        <div className="metric" key={label}>
          <span>{label}</span>
          <strong className={label === 'Total credits' ? 'credit-text' : ''}>
            {formatMoney(value, currency)}
          </strong>
        </div>
      ))}
    </div>
  );
}
