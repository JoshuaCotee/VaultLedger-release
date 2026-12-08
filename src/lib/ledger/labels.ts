import type { Transaction } from './model';
type Entry = Pick<Transaction, 'type' | 'amount' | 'status'>;
/** Plain-language name for an entry, used everywhere instead of credit/debit. */
export function entryLabel(t: Entry): string {
  if (t.type === 'adjustment') return 'Adjustment';
  if (t.status === 'pending') return t.type === 'credit' ? 'To be received' : 'To be paid';
  return t.type === 'credit' ? 'Received' : 'Paid';
}
/** Badge tone: received, paid, adjustment, or the dashed "still to come" variants. */
export function entryTone(t: Entry): string {
  if (t.type === 'adjustment') return 'adjustment';
  const base = t.type === 'credit' ? 'credit' : 'debit';
  return t.status === 'pending' ? `${base} badge-pending` : base;
}
/** Whether an entry adds money (received, or an upward adjustment). */
export function isIncoming(t: Entry): boolean {
  return t.type === 'credit' || (t.type === 'adjustment' && BigInt(t.amount) > 0n);
}
