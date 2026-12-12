import type { CSSProperties } from 'react';
import type { Account, Transaction, TransactionData } from './model';
import { settled, signedAmount } from './calculate';
/** The person an account belongs to by default; '' is the vault owner. */
export function personOf(account: Pick<Account, 'person'>) {
  return account.person?.trim() || '';
}
/** Whose money an entry is: its own person, else the account's. */
export function entryPerson(
  t: Pick<Transaction, 'person'>,
  account: Pick<Account, 'person'> | undefined,
) {
  return t.person !== undefined ? t.person.trim() : account ? personOf(account) : '';
}
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
/** Other people whose money is kept in this vault, sorted by name. */
export function people(
  accounts: Pick<Account, 'id' | 'person' | 'openingSplit'>[],
  transactions: Pick<Transaction, 'person' | 'accountId'>[] = [],
) {
  const names = new Map<string, string>();
  const add = (name: string) => {
    if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  };
  for (const p of saved) add(p.name);
  for (const a of accounts) {
    add(personOf(a));
    for (const part of (a as Pick<Account, 'openingSplit'>).openingSplit || []) add(part.person);
  }
  const ids = new Set(accounts.map((a) => a.id));
  for (const t of transactions) if (ids.has(t.accountId)) add(t.person?.trim() || '');
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}
/** True when the account's default person is the chosen one ('' = owner, null = everyone). */
export function belongsTo(account: Pick<Account, 'person'>, person: string | null) {
  return person === null || same(personOf(account), person);
}
/** True when the entry's money is the chosen person's. */
export function entryFor(
  t: Pick<Transaction, 'person'>,
  account: Pick<Account, 'person'> | undefined,
  person: string | null,
) {
  return person === null || same(entryPerson(t, account), person);
}
/**
 * One person's part of an account: the opening balance when the account is
 * theirs, plus their entries. Balances and reports work on it unchanged.
 * `person` null returns the whole account.
 */
export function personView<A extends Account, T extends Transaction>(
  account: A,
  transactions: T[],
  person: string | null,
): { account: A; transactions: T[] } {
  if (person === null) return { account, transactions };
  return {
    account: {
      ...account,
      openingBalance: openingFor(account, person).toString(),
    },
    transactions: transactions.filter((t) => entryFor(t, account, person)),
  };
}
/** The part of an account's opening balance that is the person's. */
export function openingFor(
  account: Pick<Account, 'person' | 'openingBalance' | 'openingSplit'>,
  person: string,
) {
  let amount = belongsTo(account, person) ? BigInt(account.openingBalance) : 0n;
  for (const part of account.openingSplit || []) {
    if (belongsTo(account, person)) amount -= BigInt(part.amount);
    if (same(part.person, person)) amount += BigInt(part.amount);
  }
  return amount;
}
/** True when the person has an opening balance or any entry in the account. */
export function hasMoneyIn(account: Account, transactions: Transaction[], person: string | null) {
  return (
    person === null ||
    belongsTo(account, person) ||
    (account.openingSplit || []).some((part) => same(part.person, person)) ||
    transactions.some((t) => t.accountId === account.id && entryFor(t, account, person))
  );
}
/** Each person's settled share of an account, largest first. */
export function shares(account: Account, transactions: Transaction[]) {
  const totals = new Map<string, { person: string; amount: bigint }>();
  const add = (person: string, amount: bigint) => {
    const key = person.toLowerCase(),
      row = totals.get(key) || { person, amount: 0n };
    row.amount += amount;
    totals.set(key, row);
  };
  add(personOf(account), BigInt(account.openingBalance));
  for (const part of account.openingSplit || []) {
    add(personOf(account), -BigInt(part.amount));
    add(part.person.trim(), BigInt(part.amount));
  }
  for (const t of settled(transactions)) add(entryPerson(t, account), signedAmount(t));
  return [...totals.values()]
    .filter((r) => r.amount !== 0n || same(r.person, personOf(account)))
    .sort((a, b) => (b.amount > a.amount ? 1 : b.amount < a.amount ? -1 : 0));
}
/**
 * The pair of entries that moves money from one person to another inside the
 * same account. The account balance does not change.
 */
export function moveEntries({
  from,
  to,
  amount,
  date,
  note = '',
  fromName = from,
  toName = to,
  now = new Date().toISOString(),
}: {
  from: string;
  to: string;
  amount: string;
  date: string;
  note?: string;
  fromName?: string;
  toName?: string;
  now?: string;
}): TransactionData[] {
  const base = { amount, date, notes: note, createdAt: now, updatedAt: now, move: true as const };
  return [
    {
      ...base,
      type: 'debit',
      person: from,
      description: `Moved to ${toName}`,
      reference: note.slice(0, 120),
    },
    {
      ...base,
      type: 'credit',
      person: to,
      description: `Moved from ${fromName}`,
      reference: note.slice(0, 120),
    },
  ];
}
/** Select controls cannot use '' as a value, so the vault owner is this inside them. */
export const ME = '__me__';
export const toOption = (person: string) => (person ? person : ME);
export const fromOption = (value: string) => (value === ME ? '' : value);
/**
 * The colours people can have, chosen to stay clear of the lime and coral
 * used for credit and debit. The vault owner has none.
 */
export const PERSON_COLORS = [
  '#6aa8ff',
  '#b79cff',
  '#4fd1c5',
  '#ffc857',
  '#ff8fc7',
  '#7ee0ff',
  '#c3a37a',
  '#a3e3a1',
];
export type PersonRecord = { name: string; color: string };
/** People saved in preferences; set by the app shell so every list can read them. */
let saved: PersonRecord[] = [];
export function setSavedPeople(list: PersonRecord[] | undefined) {
  saved = list || [];
}
export function savedPeople() {
  return saved;
}
/** The colour a name gets when none was picked: steady for the same name. */
export function defaultPersonColor(person: string) {
  let hash = 0;
  for (const ch of person.trim().toLowerCase()) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return PERSON_COLORS[hash % PERSON_COLORS.length];
}
export function personColor(person: string, list: PersonRecord[] = saved) {
  const name = person.trim();
  if (!name) return undefined;
  return list.find((p) => same(p.name, name))?.color || defaultPersonColor(name);
}
/** The first palette colour nobody uses yet, for a new person. */
export function nextPersonColor(list: PersonRecord[]) {
  return (
    PERSON_COLORS.find((c) => !list.some((p) => p.color === c)) ||
    PERSON_COLORS[list.length % PERSON_COLORS.length]
  );
}
/** Row props that tint an entry by whose money it is. */
export function personRow(person: string) {
  const color = personColor(person);
  return color ? { className: 'has-person', style: { '--person': color } as CSSProperties } : {};
}
