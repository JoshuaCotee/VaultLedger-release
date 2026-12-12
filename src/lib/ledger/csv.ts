import Papa from 'papaparse';
import { decimalMoney, parseMoney } from './calculate';
import { isoDate, transactionSchema, type TransactionData } from './model';

export const csvColumns = [
  'date',
  'type',
  'amount',
  'description',
  'reference',
  'notes',
  'currency',
  'previous_balance',
  'new_balance',
  'status',
  'person',
] as const;
export const csvHeader = csvColumns.join(',');
export const csvLimit = 5 * 1024 * 1024;
const formula = /^[\s\u0000-\u001f]*[=+@-]/;
function protect(value: string) {
  return value.startsWith("'") || formula.test(value) ? "'" + value : value;
}
function unprotect(value: string) {
  return value.startsWith("''") || (value.startsWith("'") && formula.test(value.slice(1)))
    ? value.slice(1)
    : value;
}
export function transactionCsv(entries: TransactionData[], currency: string): string {
  return (
    '\ufeff' +
    Papa.unparse(
      {
        fields: [...csvColumns],
        data: entries.map((t) => [
          t.date,
          t.type,
          decimalMoney(t.amount, currency),
          protect(t.description),
          protect(t.reference),
          protect(t.notes),
          currency,
          t.reconciliation ? decimalMoney(t.reconciliation.previousBalance, currency) : '',
          t.reconciliation ? decimalMoney(t.reconciliation.newBalance, currency) : '',
          t.status || '',
          protect(t.person || ''),
        ]),
      },
      { newline: '\r\n' },
    )
  );
}
export function csvTemplate(): string {
  return transactionCsv(
    [
      {
        date: '2026-01-15',
        type: 'debit',
        amount: '1250',
        description: 'Groceries',
        reference: '',
        notes: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
    'USD',
  );
}
export function parseTransactionCsv(text: string, currency: string): TransactionData[] {
  if (new TextEncoder().encode(text).length > csvLimit)
    throw new Error('Choose a CSV smaller than 5 MB.');
  const parsed = Papa.parse<string[]>(text, {
    delimiter: ',',
    preview: 1002,
    skipEmptyLines: 'greedy',
    dynamicTyping: false,
  });
  if (parsed.errors.length) throw new Error('Invalid CSV. Check quotes and column counts.');
  const [header, ...rows] = parsed.data;
  const columns = header?.map((c) => c.trim().toLowerCase());
  if (!columns || !['date', 'type', 'amount', 'description'].every((c) => columns.includes(c)))
    throw new Error('Required columns: date, type, amount, description.');
  if (
    new Set(columns).size !== columns.length ||
    columns.some((c) => !csvColumns.includes(c as (typeof csvColumns)[number]))
  )
    throw new Error('Remove duplicate or unsupported columns. See the CSV guide.');
  if (!rows.length || rows.length > 1000) throw new Error('Import 1–1,000 transactions at a time.');
  const now = new Date().toISOString();
  return rows.map((row, i) => {
    try {
      if (row.length !== columns.length) throw new Error('Column count does not match the header.');
      const value = Object.fromEntries(columns.map((c, j) => [c, row[j]]));
      const suppliedCurrency = value.currency?.trim().toUpperCase();
      if (suppliedCurrency && suppliedCurrency !== currency)
        throw new Error(`Currency must be ${currency}.`);
      let date = value.date.trim();
      const us = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date);
      if (us) date = `${us[3]}-${us[1]}-${us[2]}`;
      if (!isoDate.safeParse(date).success)
        throw new Error('Use a valid YYYY-MM-DD or MM/DD/YYYY date.');
      const type = value.type.trim().toLowerCase();
      const status = value.status?.trim().toLowerCase();
      if (status && status !== 'pending') throw new Error('Status must be pending or blank.');
      const reconciliation =
        type === 'adjustment'
          ? {
              previousBalance: parseMoney(value.previous_balance?.trim() || '', currency, true),
              newBalance: parseMoney(value.new_balance?.trim() || '', currency, true),
            }
          : undefined;
      if (type !== 'adjustment' && (value.previous_balance?.trim() || value.new_balance?.trim()))
        throw new Error('Balance columns are only for adjustments.');
      const result = transactionSchema.safeParse({
        type,
        ...(status === 'pending' ? { status } : {}),
        ...(value.person?.trim() ? { person: unprotect(value.person).trim() } : {}),
        amount: parseMoney(value.amount.trim(), currency, type === 'adjustment'),
        date,
        description: unprotect(value.description),
        reference: unprotect(value.reference || ''),
        notes: unprotect(value.notes || ''),
        createdAt: now,
        updatedAt: now,
        ...(reconciliation ? { reconciliation } : {}),
      });
      if (!result.success) throw new Error(result.error.issues[0].message);
      return result.data;
    } catch (error) {
      throw new Error(
        `Row ${i + 2}: ${error instanceof Error ? error.message : 'Invalid transaction.'}`,
      );
    }
  });
}
export function uniqueCsvEntries(entries: TransactionData[], existing: TransactionData[]) {
  const signature = (t: TransactionData) =>
    JSON.stringify([
      t.date,
      t.type,
      t.status,
      t.person || '',
      t.amount,
      t.description,
      t.reference,
      t.notes,
      t.reconciliation?.previousBalance,
      t.reconciliation?.newBalance,
    ]);
  const seen = new Set(existing.map(signature));
  return entries.filter((t) => {
    const key = signature(t);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
