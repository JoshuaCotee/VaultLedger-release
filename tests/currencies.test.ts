import test from 'node:test';
import assert from 'node:assert/strict';
import { currencyOptions, currencyInfo } from '../src/lib/ledger/currencies';
import { parseMoney, decimalMoney, minorDigits, formatMoney } from '../src/lib/ledger/calculate';
import { accountSchema, emptyBank } from '../src/lib/ledger/model';
test('every bundled currency keeps exact ISO minor units and has a display symbol', () => {
  assert(currencyOptions.length >= 150);
  assert.equal(new Set(currencyOptions.map((c) => c.code)).size, currencyOptions.length);
  for (const c of currencyOptions) {
    assert.match(c.code, /^[A-Z]{3}$/);
    assert(c.name && c.symbol);
    const decimal = c.digits ? `12.${'3'.repeat(c.digits)}` : '12';
    const minor = parseMoney(decimal, c.code);
    assert.equal(decimalMoney(minor, c.code), decimal);
    assert(
      accountSchema.safeParse({
        name: 'Example account',
        currency: c.code,
        openingBalance: '0',
        archived: false,
        color: 'slate',
        icon: 'bank',
        bank: emptyBank,
      }).success,
    );
  }
});
test('zero, three and four decimal units follow ISO rather than browser ICU conventions', () => {
  for (const [code, digits] of [
    ['PKR', 2],
    ['AMD', 2],
    ['IDR', 2],
    ['JPY', 0],
    ['UGX', 0],
    ['KWD', 3],
    ['BHD', 3],
    ['CLF', 4],
    ['UYW', 4],
  ] as const)
    assert.equal(minorDigits(code), digits);
  assert.equal(parseMoney('1.2345', 'CLF'), '12345');
  assert.equal(currencyInfo('EUR').symbol, '€');
  assert.match(formatMoney('123', 'USD'), /USD \$/);
  assert.throws(() => parseMoney('1.2', 'JPY'));
  assert.throws(() => parseMoney('1.23456', 'CLF'));
  assert.throws(() => parseMoney('9'.repeat(24) + '.9999', 'CLF'));
  assert.throws(() => currencyInfo('NOT'));
  assert.throws(() => currencyInfo('XXX'));
});
