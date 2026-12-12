import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateAmount } from '../src/lib/ledger/calculator';
import { batchEntries, pasteRows } from '../src/lib/ledger/batch';
import { providerSchema, emptyProvider } from '../src/lib/ledger/providers';
test('calculator retains exact money precision and explicit rounding', () => {
  assert.deepEqual(calculateAmount('0.1+0.2', 'USD'), { value: '0.30', rounded: false });
  assert.deepEqual(calculateAmount('(100 - 20) × 1.25', 'USD'), {
    value: '100.00',
    rounded: false,
  });
  assert.deepEqual(calculateAmount('1/3', 'KWD'), { value: '0.333', rounded: true });
  assert.equal(calculateAmount('-1.005', 'USD').value, '-1.01');
  assert.equal(calculateAmount('200*15%', 'JPY').value, '30');
  for (const invalid of ['1/0', '1e5', 'alert(1)', '(2+3', '2**9', '9'.repeat(201)])
    assert.throws(() => calculateAmount(invalid, 'USD'));
});
test('batch import validates every row before returning a saveable batch', () => {
  const rows = pasteRows('2026-12-01\tcredit\t12.345\tFirst\n2026-12-02\tdebit\t0.111\tSecond');
  assert.deepEqual(
    batchEntries(rows, 'KWD').map((r) => r.amount),
    ['12345', '111'],
  );
  assert.throws(() => batchEntries(rows, 'USD'));
  assert.throws(() => batchEntries([{ ...rows[0], date: '2026-02-30' }], 'KWD'));
  assert.throws(() => batchEntries([{ ...rows[0], amount: '0' }], 'KWD'));
  assert.deepEqual(
    pasteRows('2026-12-01\tReceived\t5\tPlain\n2026-12-02\tpaid\t1\tWords').map((r) => r.type),
    ['credit', 'debit'],
  );
  assert.throws(() => pasteRows('2026-12-01\tadjustment\t12\tNo'));
  const [mine, hers] = pasteRows('2026-12-01\tpaid\t5\tLunch\n2026-12-01\tpaid\t7\tBus\tSara');
  assert.equal(mine.person, undefined);
  assert.equal(hers.person, 'Sara');
  const [noted] = pasteRows('2026-12-01\tdebit\t9\tFuel\t\tINV-7\tTrip to Ali');
  assert.equal(noted.person, undefined);
  assert.equal(noted.reference, 'INV-7');
  assert.equal(batchEntries([noted], 'USD')[0].notes, 'Trip to Ali');
  assert.deepEqual(
    batchEntries([mine, hers], 'USD').map((t) => t.person),
    [undefined, 'Sara'],
  );
  assert.throws(() => batchEntries(Array(251).fill(rows[0]), 'KWD'));
});
test('custom account logos accept bounded raster formats only', () => {
  assert.ok(
    providerSchema.safeParse({ ...emptyProvider('cashapp'), logo: 'data:image/png;base64,YWJj' })
      .success,
  );
  for (const logo of [
    'https://tracker.invalid/logo.png',
    'data:image/svg+xml;base64,YWJj',
    'data:image/png;base64,' + 'A'.repeat(180001),
  ])
    assert.equal(providerSchema.safeParse({ ...emptyProvider('other'), logo }).success, false);
});
