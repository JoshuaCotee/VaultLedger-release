import type { Account, Transaction, TransactionData } from './model';
import { isPending } from './calculate';
import { entryPerson } from './people';
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** A display name for a person value, where '' is the vault owner. */
export type Namer = (person: string) => string;
/**
 * When someone's money pays for another person, the pending entry that tracks
 * the payback: money still to be received by the payer, owed by the other.
 */
export function iouFor(
  payment: TransactionData,
  payer: string,
  due: string,
  name: Namer,
  now = new Date().toISOString(),
): TransactionData | null {
  const owedBy = payment.paidFor?.trim();
  if (payment.type !== 'debit' || owedBy === undefined || same(owedBy, payer)) return null;
  return {
    type: 'credit',
    status: 'pending',
    person: payer,
    owedBy,
    amount: payment.amount,
    date: due,
    description: `${iouTitle(payer, owedBy, name)} · ${payment.description}`.slice(0, 240),
    reference: payment.reference,
    notes: '',
    createdAt: now,
    updatedAt: now,
  };
}
/** "Sara owes you", "You owe Sara" or "Ali owes Sara". */
export function iouTitle(payer: string, owedBy: string, name: Namer) {
  if (!payer) return `${name(owedBy)} owes you`;
  if (!owedBy) return `You owe ${name(payer)}`;
  return `${name(owedBy)} owes ${name(payer)}`;
}
export function isIou(t: Pick<Transaction, 'owedBy' | 'status'>) {
  return t.owedBy !== undefined && isPending(t);
}
/**
 * Settling a pending entry, fully or in part. `paid` is the amount that
 * arrived; anything less leaves the rest pending as a new entry.
 */
export function settleParts(
  t: Transaction,
  paid: bigint = BigInt(t.amount),
  date: string,
  now = new Date().toISOString(),
): { settled: TransactionData; rest: TransactionData | null } {
  const total = BigInt(t.amount);
  if (paid <= 0n) throw new Error('Enter an amount greater than zero.');
  if (paid > total) throw new Error('That is more than what is left to settle.');
  const { id: _id, accountId: _account, revision: _revision, status: _status, ...data } = t;
  return {
    settled: { ...data, amount: paid.toString(), date, updatedAt: now },
    rest:
      paid < total
        ? {
            ...data,
            status: 'pending',
            amount: (total - paid).toString(),
            createdAt: now,
            updatedAt: now,
          }
        : null,
  };
}
/** Splits a repayment over someone's IOUs, oldest due first. */
export function applyRepayment(ious: Transaction[], amount: bigint) {
  let left = amount;
  const parts: { entry: Transaction; paid: bigint }[] = [];
  for (const t of [...ious].sort(
    (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt),
  )) {
    if (left <= 0n) break;
    const paid = BigInt(t.amount) < left ? BigInt(t.amount) : left;
    parts.push({ entry: t, paid });
    left -= paid;
  }
  return { parts, unused: left };
}
/**
 * Net money owed between the vault owner and each other person, from open
 * IOUs. Positive: they owe you. Negative: you owe them.
 */
export function balancesWithOwner(transactions: Transaction[], accounts: Account[]) {
  const byPerson = new Map<
    string,
    { person: string; net: bigint; items: number; oldest: string }
  >();
  for (const t of transactions) {
    if (!isIou(t)) continue;
    const payer = entryPerson(
        t,
        accounts.find((a) => a.id === t.accountId),
      ),
      owedBy = t.owedBy!.trim();
    let other: string, sign: bigint;
    if (!payer && owedBy) [other, sign] = [owedBy, 1n];
    else if (payer && !owedBy) [other, sign] = [payer, -1n];
    else continue;
    const key = other.toLowerCase(),
      row = byPerson.get(key) || {
        person: other,
        net: 0n,
        items: 0,
        oldest: t.createdAt.slice(0, 10),
      };
    row.net += sign * BigInt(t.amount);
    row.items += 1;
    if (t.createdAt.slice(0, 10) < row.oldest) row.oldest = t.createdAt.slice(0, 10);
    byPerson.set(key, row);
  }
  return [...byPerson.values()].filter((r) => r.net !== 0n);
}
/**
 * Payments made for a person with someone else's money. They count as that
 * person's spending in their view, but not against their balance: the payer's
 * money paid for them, and the IOU tracks the payback.
 */
export function paidForPerson(
  transactions: Transaction[],
  accounts: Account[],
  person: string,
  from: string,
  to: string,
) {
  return transactions.filter((t) => {
    if (t.type !== 'debit' || isPending(t) || t.paidFor === undefined) return false;
    if (t.date < from || t.date > to || !same(t.paidFor, person)) return false;
    return !same(
      entryPerson(
        t,
        accounts.find((a) => a.id === t.accountId),
      ),
      person,
    );
  });
}
