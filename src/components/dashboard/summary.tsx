import { displayMoney } from '@/lib/ledger/calculate';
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
      <div className="metric">
        <span>Balance at start</span>
        <strong>{displayMoney(opening, currency)}</strong>
      </div>
      <div className="metric">
        <span>Received</span>
        <strong className="credit-text">+{displayMoney(credits, currency)}</strong>
      </div>
      <div className="metric">
        <span>Paid</span>
        <strong className="debit-text">−{displayMoney(debits, currency)}</strong>
      </div>
      <div className="metric">
        <span>Balance at end</span>
        <strong>{displayMoney(closing, currency)}</strong>
      </div>
    </div>
  );
}
