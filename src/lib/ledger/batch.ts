import { isoDate, transactionSchema, type TransactionData } from './model';
import { parseMoney } from './calculate';
export type BatchRow = {
  id: string;
  date: string;
  type: 'credit' | 'debit';
  amount: string;
  description: string;
  /** Whose money; undefined uses the account's person, '' is the vault owner. */
  person?: string;
  reference?: string;
  notes?: string;
};
export function batchEntries(rows: BatchRow[], currency: string): TransactionData[] {
  if (!rows.length || rows.length > 250) throw new Error('Add 1–250 entries.');
  const now = new Date().toISOString();
  return rows.map((row, index) => {
    try {
      return transactionSchema.parse({
        type: row.type,
        ...(row.person !== undefined ? { person: row.person.trim() } : {}),
        amount: parseMoney(row.amount, currency),
        date: isoDate.parse(row.date),
        description: row.description,
        reference: row.reference || '',
        notes: row.notes || '',
        createdAt: now,
        updatedAt: now,
      });
    } catch (e) {
      throw new Error(
        `Row ${index + 1}: ${e instanceof Error && !(e instanceof SyntaxError) ? e.message : 'Check the values.'}`,
      );
    }
  });
}
/**
 * Rows pasted from a spreadsheet, tab separated: date, type, amount,
 * description, then optionally person, reference and notes.
 */
export function pasteRows(text: string): BatchRow[] {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length > 250 || text.length > 100000) throw new Error('Paste up to 250 rows.');
  return lines.map((line, index) => {
    const [date, kind, amount, description, person, reference, notes] = line.split('\t');
    const type = ({ credit: 'credit', received: 'credit', debit: 'debit', paid: 'debit' } as const)[
      kind?.trim().toLowerCase() as 'credit'
    ];
    if (!date || !type || !amount || !description?.trim())
      throw new Error(
        `Row ${index + 1}: use Date, Type, Amount, Description (and optionally Person, Reference, Notes) separated by tabs.`,
      );
    return {
      id: crypto.randomUUID(),
      date,
      type,
      amount,
      description: description.trim(),
      ...(person?.trim() ? { person: person.trim() } : {}),
      ...(reference?.trim() ? { reference: reference.trim().slice(0, 120) } : {}),
      ...(notes?.trim() ? { notes: notes.trim().slice(0, 3000) } : {}),
    };
  });
}
