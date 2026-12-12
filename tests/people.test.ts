import test from 'node:test';
import assert from 'node:assert/strict';
import { balance } from '../src/lib/ledger/calculate';
import { emptyBank, type Account, type Transaction } from '../src/lib/ledger/model';
import { moveEntries, people, personView, shares } from '../src/lib/ledger/people';
import {
  applyRepayment,
  balancesWithOwner,
  iouFor,
  paidForPerson,
  settleParts,
} from '../src/lib/ledger/iou';
const account = (id: string, opening: string, person?: string): Account => ({
  id,
  name: id,
  ...(person ? { person } : {}),
  currency: 'USD',
  openingBalance: opening,
  archived: false,
  color: 'slate',
  icon: 'bank',
  bank: emptyBank,
  revision: 1,
  createdAt: '2026-12-01T00:00:00.000Z',
});
let n = 0;
const entry = (
  accountId: string,
  type: 'credit' | 'debit',
  amount: string,
  extra: Partial<Transaction> = {},
): Transaction => ({
  id: `t${++n}`,
  accountId,
  revision: 1,
  type,
  amount,
  date: '2026-12-05',
  description: 'Entry',
  reference: '',
  notes: '',
  createdAt: `2026-12-05T00:00:${String(n).padStart(2, '0')}.000Z`,
  updatedAt: '2026-12-05T00:00:00.000Z',
  ...extra,
});
const name = (p: string) => p || 'You';
test('per-person balances split one shared account', () => {
  const bank = account('bank', '100000');
  const tx = [
    entry('bank', 'credit', '30000', { person: 'Sara' }),
    entry('bank', 'debit', '5000', { person: 'Sara' }),
    entry('bank', 'debit', '10000'),
  ];
  const view = (p: string | null) => {
    const x = personView(bank, tx, p);
    return balance(x.account, x.transactions);
  };
  assert.equal(view(null), '115000');
  assert.equal(view(''), '90000');
  assert.equal(view('sara'), '25000');
  assert.deepEqual(
    shares(bank, tx).map((s) => [s.person, s.amount]),
    [
      ['', 90000n],
      ['Sara', 25000n],
    ],
  );
  assert.deepEqual(people([bank], tx), ['Sara']);
});
test("an account's person owns its opening balance and unmarked entries", () => {
  const wallet = account('wallet', '20000', 'Sara');
  const tx = [entry('wallet', 'debit', '5000'), entry('wallet', 'credit', '1000', { person: '' })];
  const sara = personView(wallet, tx, 'Sara'),
    me = personView(wallet, tx, '');
  assert.equal(balance(sara.account, sara.transactions), '15000');
  assert.equal(balance(me.account, me.transactions), '1000');
});
test('moving money between people keeps the account balance', () => {
  const bank = account('bank', '50000');
  const moved = moveEntries({ from: '', to: 'Sara', amount: '20000', date: '2026-12-06' }).map(
    (t, i) => ({ ...t, id: `m${i}`, accountId: 'bank', revision: 1 }),
  );
  assert.equal(balance(bank, moved), '50000');
  assert.deepEqual(
    shares(bank, moved).map((s) => [s.person, s.amount]),
    [
      ['', 30000n],
      ['Sara', 20000n],
    ],
  );
});
test('paying for someone else creates an IOU for the payer', () => {
  const payment = entry('bank', 'debit', '6430', { description: 'Groceries', paidFor: 'Sara' });
  const iou = iouFor(payment, '', '2026-12-20', name)!;
  assert.equal(iou.type, 'credit');
  assert.equal(iou.status, 'pending');
  assert.equal(iou.person, '');
  assert.equal(iou.owedBy, 'Sara');
  assert.equal(iou.description, 'Sara owes you · Groceries');
  assert.equal(iouFor({ ...payment, paidFor: '' }, '', '2026-12-20', name), null);
  const reverse = iouFor({ ...payment, paidFor: '' }, 'Sara', '2026-12-20', name)!;
  assert.equal(reverse.description, 'You owe Sara · Groceries');
});
test('IOUs settle in part or in full and net out per person', () => {
  const bank = account('bank', '0');
  const owed = [
    entry('bank', 'credit', '3000', { status: 'pending', owedBy: 'Sara', date: '2026-12-01' }),
    entry('bank', 'credit', '5000', { status: 'pending', owedBy: 'Sara', date: '2026-12-03' }),
    entry('bank', 'credit', '1000', { status: 'pending', person: 'Sara', owedBy: '' }),
  ];
  assert.deepEqual(
    balancesWithOwner(owed, [bank]).map((r) => [r.person, r.net, r.items]),
    [['Sara', 7000n, 3]],
  );
  const { parts, unused } = applyRepayment(owed.slice(0, 2), 4000n);
  assert.deepEqual(
    parts.map((p) => [p.entry.date, p.paid]),
    [
      ['2026-12-01', 3000n],
      ['2026-12-03', 1000n],
    ],
  );
  assert.equal(unused, 0n);
  const partial = settleParts(owed[1], 1000n, '2026-12-08');
  assert.equal(partial.settled.status, undefined);
  assert.equal(partial.settled.amount, '1000');
  assert.equal(partial.settled.owedBy, 'Sara');
  assert.equal(partial.rest?.status, 'pending');
  assert.equal(partial.rest?.amount, '4000');
  assert.equal(settleParts(owed[0], undefined, '2026-12-08').rest, null);
  assert.throws(() => settleParts(owed[0], 4000n, '2026-12-08'));
});
test('a split opening balance gives each person their part', () => {
  const bank = {
    ...account('bank', '100000'),
    openingSplit: [{ person: 'Sara', amount: '25400' }],
  };
  const view = (p: string | null) => {
    const x = personView(bank, [], p);
    return balance(x.account, x.transactions);
  };
  assert.equal(view(null), '100000');
  assert.equal(view(''), '74600');
  assert.equal(view('Sara'), '25400');
  assert.deepEqual(
    shares(bank, []).map((s) => [s.person, s.amount]),
    [
      ['', 74600n],
      ['Sara', 25400n],
    ],
  );
  assert.deepEqual(people([bank]), ['Sara']);
});
test('payments made for someone count as their spending, not against their balance', () => {
  const bank = account('bank', '0');
  const tx = [
    entry('bank', 'debit', '6430', { paidFor: 'Sara', description: 'Groceries' }),
    entry('bank', 'debit', '1000', { person: 'Sara' }),
    entry('bank', 'debit', '500', { paidFor: 'Sara', date: '2026-11-30' }),
    entry('bank', 'debit', '700', { paidFor: 'Sara', status: 'pending' }),
  ];
  assert.deepEqual(
    paidForPerson(tx, [bank], 'sara', '2026-12-01', '2026-12-31').map((t) => t.amount),
    ['6430'],
  );
  const sara = personView(bank, tx, 'Sara');
  assert.equal(balance(sara.account, sara.transactions), '-1000');
  assert.equal(paidForPerson(tx, [bank], '', '2026-12-01', '2026-12-31').length, 0);
});
test('saved people keep their picked colour; older preferences still load', async () => {
  const { workspacePreferencesSchema } = await import('../src/lib/vault/preferences-model');
  const base = { version: 1, name: 'Alex', currency: 'USD', appearance: 'dark' } as const;
  assert.ok(workspacePreferencesSchema.safeParse(base).success);
  const withPeople = { ...base, people: [{ name: 'Sara', color: '#ffc857' }] };
  assert.ok(workspacePreferencesSchema.safeParse(withPeople).success);
  assert.ok(
    !workspacePreferencesSchema.safeParse({ ...base, people: [{ name: 'Sara', color: 'red' }] })
      .success,
  );
  const { personColor, defaultPersonColor, nextPersonColor, PERSON_COLORS } =
    await import('../src/lib/ledger/people');
  assert.equal(personColor('sara', withPeople.people), '#ffc857');
  assert.equal(personColor('Ali', withPeople.people), defaultPersonColor('Ali'));
  assert.equal(personColor('', withPeople.people), undefined);
  assert.equal(nextPersonColor([{ name: 'A', color: PERSON_COLORS[0] }]), PERSON_COLORS[1]);
});
