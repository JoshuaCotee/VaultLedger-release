import { test } from 'node:test';
import assert from 'node:assert/strict';
import Papa from 'papaparse';
import {
  csvHeader,
  csvLimit,
  csvTemplate,
  parseTransactionCsv,
  transactionCsv,
  uniqueCsvEntries,
} from '../src/lib/ledger/csv';

const header = 'date,type,amount,description';
test('CSV handles quotes, multiline text, US dates and exact currency precision', () => {
  const rows = parseTransactionCsv(
    header + ',notes\n12/03/2026,debit,12.345,"Food, coffee","Line one\nLine ""two"""',
    'KWD',
  );
  assert.equal(rows[0].amount, '12345');
  assert.equal(rows[0].date, '2026-12-03');
  assert.equal(rows[0].notes, 'Line one\nLine "two"');
  assert.equal(parseTransactionCsv(header + '\n2026-01-01,credit,12,Pay', 'JPY')[0].amount, '12');
  assert.deepEqual(
    parseTransactionCsv(transactionCsv(rows, 'KWD'), 'KWD').map(
      ({ createdAt: _c, updatedAt: _u, ...t }) => t,
    ),
    rows.map(({ createdAt: _c, updatedAt: _u, ...t }) => t),
  );
});
test('CSV validates the full batch and rejects unsupported or malformed input', () => {
  for (const text of [
    header + '\n2026-02-30,debit,1,No',
    header + '\n2026-01-01,debit,0,No',
    header + '\n2026-01-01,debit,-1,No',
    header + '\n2026-01-01,debit,1.001,No',
    header + ',currency\n2026-01-01,credit,1,No,EUR',
    header + ',account\n2026-01-01,credit,1,No,Other',
    header + ',amount\n2026-01-01,credit,1,No,2',
    header + '\n2026-01-01,credit,1,"Unclosed',
    header + '\n2026-01-01,credit,1,Extra,column',
    header + '\n2026-01-01,adjustment,1,Missing balances',
    header + '\n2026-01-01,credit,1,Valid\n2026-01-02,debit,0,Invalid',
    header,
    header + '\n2026-01-01,credit,1,Repeated'.repeat(1001),
    'a'.repeat(csvLimit + 1),
  ])
    assert.throws(() => parseTransactionCsv(text, 'USD'));
});
test('CSV protects spreadsheet formula cells without losing original text', () => {
  const base = parseTransactionCsv(csvTemplate(), 'USD')[0];
  for (const text of [
    '=1+1',
    '+SUM(A1)',
    '-1+2',
    '@SUM(A1)',
    ' \t=1',
    "'literal",
    "'=1+1",
    'Plain text',
  ]) {
    const csv = transactionCsv(
      [{ ...base, description: text, reference: text, notes: text }],
      'USD',
    );
    const cells = Papa.parse<string[]>(csv).data[1];
    if (text !== 'Plain text') assert.ok(cells[3].startsWith("'"));
    const [row] = parseTransactionCsv(csv, 'USD');
    assert.deepEqual([row.description, row.reference, row.notes], [text.trim(), text, text]);
  }
  assert.ok(transactionCsv([], 'USD').startsWith('\ufeff' + csvHeader + '\r\n'));
});
test('CSV preserves adjustments and only skips exact matches when requested', () => {
  const csv =
    'date,type,amount,description,reference,notes,currency,previous_balance,new_balance' +
    '\n2026-01-01,adjustment,-1.50,Correction,,,USD,5.00,3.50';
  const [row] = parseTransactionCsv(csv, 'USD');
  assert.deepEqual(row.reconciliation, { previousBalance: '500', newBalance: '350' });
  assert.equal(row.amount, '-150');
  assert.equal(parseTransactionCsv(transactionCsv([row], 'USD'), 'USD')[0].amount, '-150');
  assert.throws(() => parseTransactionCsv(csv.replace('3.50', '4.50'), 'USD'));
  assert.equal(uniqueCsvEntries([row, row], []).length, 1);
  assert.equal(uniqueCsvEntries([row], [row]).length, 0);
  assert.equal(uniqueCsvEntries([{ ...row, notes: 'Different' }], [row]).length, 1);
});

test('CSV preserves pending entries without merging them with settled payments', () => {
  const [pending] = parseTransactionCsv(
    header + ',status\n2026-12-20,debit,25,Upcoming bill,pending',
    'USD',
  );
  assert.equal(pending.status, 'pending');
  assert.equal(parseTransactionCsv(transactionCsv([pending], 'USD'), 'USD')[0].status, 'pending');
  const { status: _status, ...settled } = pending;
  assert.equal(uniqueCsvEntries([pending], [settled]).length, 1);
  assert.equal(uniqueCsvEntries([pending], [pending]).length, 0);
  assert.throws(() =>
    parseTransactionCsv(header + ',status\n2026-12-20,debit,25,Bill,unknown', 'USD'),
  );
});
