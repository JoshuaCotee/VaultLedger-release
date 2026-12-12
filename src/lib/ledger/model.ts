import { z } from '@/lib/validation';
import { currencies } from './currencies';
import { providerSchema } from './providers';
export { currencies } from './currencies';
export const moneyString = z.string().regex(/^-?\d{1,27}$/);
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (v) =>
      !Number.isNaN(Date.parse(v)) && new Date(`${v}T12:00:00Z`).toISOString().slice(0, 10) === v,
    'Choose a valid date.',
  );
export const accountSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    // Whose money the account holds, e.g. "Sara". Missing or empty means the vault owner.
    person: z.string().trim().max(60).optional(),
    // Parts of the opening balance that belong to other people; the rest is the account person's.
    openingSplit: z
      .array(z.object({ person: z.string().trim().max(60), amount: moneyString }).strict())
      .max(20)
      .optional(),
    currency: z.enum(currencies),
    openingBalance: moneyString,
    archived: z.boolean(),
    color: z.enum(['slate', 'blue', 'emerald', 'violet', 'amber']),
    icon: z.enum(['bank', 'wallet', 'building']),
    provider: providerSchema.optional(),
    bank: z
      .object({
        name: z.string().max(120),
        holder: z.string().max(120),
        title: z.string().max(120),
        number: z.string().max(100),
        iban: z.string().max(100),
        branch: z.string().max(160),
        code: z.string().max(40),
        type: z.string().max(80),
        notes: z.string().max(3000),
      })
      .strict(),
  })
  .strict();
export type AccountData = z.infer<typeof accountSchema>;
export type Account = AccountData & { id: string; revision: number; createdAt: string };
export const transactionSchema = z
  .object({
    type: z.enum(['credit', 'debit', 'adjustment']),
    // 'pending' marks money still to be received or paid; `date` is then the due date.
    status: z.enum(['pending']).optional(),
    // Whose money this entry is. Missing means the account's person; '' means the vault owner.
    person: z.string().trim().max(60).optional(),
    // One half of moving money between people inside the same account.
    move: z.literal(true).optional(),
    // On a payment: the person it was for, when that is not whose money paid it.
    paidFor: z.string().trim().max(60).optional(),
    // On a pending entry: the person who owes it back (an IOU).
    owedBy: z.string().trim().max(60).optional(),
    amount: moneyString,
    date: isoDate,
    description: z.string().trim().min(1).max(240),
    reference: z.string().max(120),
    notes: z.string().max(3000),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
    reconciliation: z
      .object({ previousBalance: moneyString, newBalance: moneyString })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((t, c) => {
    if (t.status === 'pending' && t.type === 'adjustment')
      c.addIssue({ code: 'custom', message: 'Adjustments cannot be pending.', path: ['status'] });
    if (t.type !== 'adjustment' && BigInt(t.amount) <= 0n)
      c.addIssue({
        code: 'custom',
        message: 'Amount must be greater than zero.',
        path: ['amount'],
      });
    if (
      t.type === 'adjustment' &&
      (!t.reconciliation ||
        BigInt(t.reconciliation.newBalance) - BigInt(t.reconciliation.previousBalance) !==
          BigInt(t.amount))
    )
      c.addIssue({ code: 'custom', message: 'Invalid reconciliation.' });
  });
export type TransactionData = z.infer<typeof transactionSchema>;
export type Transaction = TransactionData & { id: string; accountId: string; revision: number };
export const emptyBank: AccountData['bank'] = {
  name: '',
  holder: '',
  title: '',
  number: '',
  iban: '',
  branch: '',
  code: '',
  type: '',
  notes: '',
};
export const snapshotSchema = z
  .object({
    version: z.literal(1),
    generatedAt: z.string().datetime(),
    accountName: z.string().max(100),
    currency: z.enum(currencies),
    from: isoDate,
    to: isoDate,
    openingBalance: moneyString,
    transactions: z
      .array(z.object({ id: z.string().uuid(), data: transactionSchema }).strict())
      .max(10000),
  })
  .strict()
  .refine(
    (s) =>
      s.from <= s.to && s.transactions.every((t) => t.data.date >= s.from && t.data.date <= s.to),
    'Invalid sharing scope.',
  );
export type Snapshot = z.infer<typeof snapshotSchema>;
