import type { Account, Transaction } from './model';
import { currencyInfo } from './currencies';

export function minorDigits(currency: string): number {
  return currencyInfo(currency).digits;
}
export function parseMoney(value: string, currency: string, signed = false): string {
  const digits = minorDigits(currency);
  const match = value.trim().match(/^(-?)(\d{1,24})(?:\.(\d+))?$/);
  if (!match || (!signed && match[1]) || (match[3]?.length ?? 0) > digits)
    throw new Error(`Enter a valid ${currency} amount with up to ${digits} decimal places.`);
  const result = BigInt(`${match[1]}${match[2]}${(match[3] || '').padEnd(digits, '0')}`);
  if (result.toString().replace('-', '').length > 27) throw new Error('Amount is too large.');
  if (!signed && result <= 0n) throw new Error('Amount must be greater than zero.');
  return result.toString();
}
export function decimalMoney(value: string | bigint, currency: string): string {
  const minor = BigInt(value),
    digits = minorDigits(currency),
    absolute = (minor < 0n ? -minor : minor).toString().padStart(digits + 1, '0');
  return `${minor < 0n ? '-' : ''}${digits ? `${absolute.slice(0, -digits)}.${absolute.slice(-digits)}` : absolute}`;
}
export function formatMoney(value: string | bigint, currency: string): string {
  const decimal = decimalMoney(value, currency),
    [whole, fraction] = decimal.replace('-', '').split('.');
  const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(
    BigInt(whole),
  );
  const symbol = currencyInfo(currency).symbol;
  return `${decimal.startsWith('-') ? '−' : ''}${currency}${symbol !== currency ? ' ' + symbol : ''} ${grouped}${fraction ? '.' + fraction : ''}`;
}
const shortSymbols = new Map<string, string>();
/**
 * Short money label for dashboards: "$12,480.50", "CA$40.00", "€3.10", "KWD 20.000".
 * Uses the platform's distinguishing symbol (USD "$", CAD "CA$") and falls back to formatMoney.
 */
export function displayMoney(value: string | bigint, currency: string): string {
  let symbol = shortSymbols.get(currency);
  if (symbol === undefined) {
    try {
      symbol =
        new Intl.NumberFormat('en-US', { style: 'currency', currency })
          .formatToParts(0)
          .find((p) => p.type === 'currency')?.value || '';
    } catch {
      symbol = '';
    }
    shortSymbols.set(currency, symbol);
  }
  if (!symbol) return formatMoney(value, currency);
  const decimal = decimalMoney(value, currency),
    [whole, fraction] = decimal.replace('-', '').split('.'),
    grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(BigInt(whole));
  return `${decimal.startsWith('-') ? '−' : ''}${symbol}${/[A-Za-z]$/.test(symbol) ? '\u00a0' : ''}${grouped}${fraction ? '.' + fraction : ''}`;
}
export function signedAmount(t: Pick<Transaction, 'type' | 'amount'>): bigint {
  return t.type === 'debit' ? -BigInt(t.amount) : BigInt(t.amount);
}
export function isPending(t: Pick<Transaction, 'status'>): boolean {
  return t.status === 'pending';
}
/** Entries that already happened. Pending ones (to be received / to be paid) never touch a balance. */
export function settled<T extends Pick<Transaction, 'status'>>(transactions: T[]): T[] {
  return transactions.filter((t) => !isPending(t));
}
export function pendingTotals(transactions: Pick<Transaction, 'status' | 'type' | 'amount'>[]) {
  let toReceive = 0n,
    toPay = 0n;
  for (const t of transactions)
    if (isPending(t)) {
      if (t.type === 'credit') toReceive += BigInt(t.amount);
      else if (t.type === 'debit') toPay += BigInt(t.amount);
    }
  return { toReceive: toReceive.toString(), toPay: toPay.toString() };
}
export function ordered(transactions: Transaction[]): Transaction[] {
  return [...transactions].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
}
export function ledger(opening: string, transactions: Transaction[]) {
  let balance = BigInt(opening);
  return ordered(settled(transactions)).map((transaction) => ({
    ...transaction,
    runningBalance: (balance += signedAmount(transaction)).toString(),
  }));
}
export function balance(
  account: Pick<Account, 'openingBalance'>,
  transactions: Transaction[],
): string {
  return settled(transactions)
    .reduce((sum, t) => sum + signedAmount(t), BigInt(account.openingBalance))
    .toString();
}
export function report(
  account: Pick<Account, 'openingBalance'>,
  transactions: Transaction[],
  from: string,
  to: string,
) {
  const all = ordered(settled(transactions));
  const opening = all
    .filter((t) => t.date < from)
    .reduce((sum, t) => sum + signedAmount(t), BigInt(account.openingBalance));
  const selected = all.filter((t) => t.date >= from && t.date <= to);
  let credits = 0n,
    debits = 0n;
  for (const t of selected) {
    const signed = signedAmount(t);
    if (signed >= 0n) credits += signed;
    else debits -= signed;
  }
  return {
    opening: opening.toString(),
    credits: credits.toString(),
    debits: debits.toString(),
    closing: (opening + credits - debits).toString(),
    transactions: ledger(opening.toString(), selected),
  };
}
export function monthRange(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Invalid month.');
  const last = new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0),
  ).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${last}` };
}
