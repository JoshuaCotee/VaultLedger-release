import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseMoney,
  formatMoney,
  ledger,
  balance,
  report,
  monthRange,
} from '../src/lib/ledger/calculate';
import { transactionSchema, type Transaction } from '../src/lib/ledger/model';
const tx = (
  id: string,
  type: Transaction['type'],
  amount: string,
  date = '2026-12-03',
): Transaction => ({
  id,
  accountId: 'a',
  revision: 1,
  type,
  amount,
  date,
  description: 'test',
  reference: '',
  notes: '',
  createdAt: `2026-12-03T00:00:0${id}Z`,
  updatedAt: '2026-12-03T00:00:00Z',
});
test('precise decimals never round through floating point', () => {
  assert.equal(parseMoney('0.10', 'PKR'), '10');
  assert.equal(formatMoney('900000', 'PKR'), 'PKR Rs 9,000.00');
  assert.equal(formatMoney('1234', 'KWD'), 'KWD د.ك 1.234');
  assert.equal(formatMoney('100', 'JPY'), 'JPY ¥ 100');
  assert.equal(parseMoney('9007199254740993.99', 'USD'), '900719925474099399');
  assert.equal(parseMoney('1.234', 'KWD'), '1234');
  assert.equal(parseMoney('10', 'JPY'), '10');
  assert.throws(() => parseMoney('1.001', 'USD'));
  assert.throws(() => parseMoney('0', 'PKR'));
  assert.throws(() => parseMoney('-1', 'PKR'));
  assert.equal(formatMoney('900719925474099399', 'USD'), 'USD $ 9,007,199,254,740,993.99');
});
test('deterministic running balances recalculate after old edits and deletes', () => {
  const records = [tx('2', 'debit', '30'), tx('1', 'credit', '100')];
  assert.deepEqual(
    ledger('50', records).map((t) => t.runningBalance),
    ['150', '120'],
  );
  assert.equal(
    balance({ openingBalance: '50' }, [...records.slice(0, 1), { ...records[1], amount: '200' }]),
    '220',
  );
  assert.equal(
    balance(
      { openingBalance: '50' },
      records.filter((t) => t.id !== '1'),
    ),
    '20',
  );
});
test('monthly opening includes all earlier history and boundary dates are included', () => {
  const records = [
    tx('1', 'credit', '100', '2026-11-30'),
    tx('2', 'debit', '40', '2026-12-01'),
    tx('3', 'credit', '60', '2026-12-31'),
    tx('4', 'debit', '500', '2027-01-01'),
  ];
  const r = report({ openingBalance: '20' }, records, '2026-12-01', '2026-12-31');
  assert.deepEqual([r.opening, r.credits, r.debits, r.closing], ['120', '60', '40', '140']);
  assert.equal(r.transactions.length, 2);
  assert.deepEqual(monthRange('2028-02'), { from: '2028-02-01', to: '2028-02-29' });
});
test('reconciliation is a signed ledger entry with validated before/after history', () => {
  const adjustment = {
    ...tx('2', 'adjustment', '-50'),
    reconciliation: { previousBalance: '100', newBalance: '50' },
  };
  assert.equal(balance({ openingBalance: '100' }, [adjustment]), '50');
  const { id: _id, accountId: _accountId, revision: _revision, ...data } = adjustment;
  assert.ok(transactionSchema.safeParse(data).success);
  assert.ok(!transactionSchema.safeParse({ ...data, amount: '50' }).success);
  assert.ok(!transactionSchema.safeParse({ ...data, type: 'credit', amount: '0' }).success);
});
test('pending entries never change balances, ledgers or reports', async () => {
  const { pendingTotals, settled } = await import('../src/lib/ledger/calculate');
  const due = (id: string, type: 'credit' | 'debit', amount: string): Transaction => ({
    ...tx(id, type, amount, '2026-12-20'),
    status: 'pending',
  });
  const entries = [tx('1', 'credit', '1000'), due('2', 'debit', '300'), due('3', 'credit', '50')];
  assert.equal(balance({ openingBalance: '0' }, entries), '1000');
  assert.equal(ledger('0', entries).length, 1);
  const r = report({ openingBalance: '0' }, entries, '2026-12-01', '2026-12-31');
  assert.equal(r.credits, '1000');
  assert.equal(r.debits, '0');
  assert.equal(settled(entries).length, 1);
  assert.deepEqual(pendingTotals(entries), { toReceive: '50', toPay: '300' });
});
test('pending status is optional, and adjustments cannot be pending', () => {
  const base = {
    type: 'debit' as const,
    amount: '100',
    date: '2026-12-20',
    description: 'Electricity bill',
    reference: '',
    notes: '',
    createdAt: '2026-12-08T00:00:00.000Z',
    updatedAt: '2026-12-08T00:00:00.000Z',
  };
  assert.ok(transactionSchema.safeParse(base).success);
  assert.ok(transactionSchema.safeParse({ ...base, status: 'pending' }).success);
  assert.ok(!transactionSchema.safeParse({ ...base, status: 'later' }).success);
  assert.ok(
    !transactionSchema.safeParse({
      ...base,
      type: 'adjustment',
      status: 'pending',
      reconciliation: { previousBalance: '0', newBalance: '100' },
    }).success,
  );
});
test('dashboard money labels are short but unambiguous', async () => {
  const { displayMoney } = await import('../src/lib/ledger/calculate');
  assert.equal(displayMoney('1248050', 'USD'), '$12,480.50');
  assert.equal(displayMoney('-4500', 'USD'), '−$45.00');
  assert.equal(displayMoney('20000', 'KWD'), 'KWD 20.000');
  assert.equal(displayMoney('4000', 'CAD'), 'CA$40.00');
});
