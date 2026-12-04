import { z } from '@/lib/validation';
import { envelopeSchema, type Envelope } from '../encryption/crypto';
const encryptedRecordSchema = z
  .object({
    id: z.string().uuid(),
    owner_id: z.string().uuid(),
    payload: envelopeSchema,
    revision: z.number().int().positive(),
    created_at: z.string(),
    account_id: z.string().uuid().optional(),
  })
  .strict();
export type EncryptedRecord = z.infer<typeof encryptedRecordSchema>;
const recordsSchema = z
  .object({
    accounts: z.array(encryptedRecordSchema),
    transactions: z.array(encryptedRecordSchema),
    audits: z.array(z.record(z.string(), z.unknown())),
  })
  .strict();
export type EncryptedRecords = z.infer<typeof recordsSchema>;
const currentSchema = z
  .object({
    version: z.literal(2),
    owner: z.string().uuid(),
    records: recordsSchema,
    preferences: envelopeSchema.nullable(),
    archives: z.array(z.unknown()).default([]),
  })
  .strict();
const previousSchema = z.object({
  version: z.literal(1),
  owner: z.string().uuid(),
  base: recordsSchema.extend({ key: z.null(), shares: z.array(z.unknown()).max(0) }),
  pending: z.array(z.unknown()).max(0),
  preferences: envelopeSchema.nullable().default(null),
  archives: z.array(z.unknown()),
  conflict: z.null(),
});
export const documentSchema = z
  .union([
    currentSchema,
    previousSchema.transform((value) => ({
      version: 2 as const,
      owner: value.owner,
      records: {
        accounts: value.base.accounts,
        transactions: value.base.transactions,
        audits: value.base.audits,
      },
      preferences: value.preferences,
      archives: value.archives,
    })),
  ])
  .superRefine((document, context) => {
    const accounts = new Set<string>(),
      transactions = new Set<string>();
    for (const row of document.records.accounts) {
      if (row.owner_id !== document.owner || accounts.has(row.id))
        context.addIssue({
          code: 'custom',
          message: 'Invalid account ownership or duplicate account.',
        });
      accounts.add(row.id);
    }
    for (const row of document.records.transactions) {
      if (
        row.owner_id !== document.owner ||
        transactions.has(row.id) ||
        !row.account_id ||
        !accounts.has(row.account_id)
      )
        context.addIssue({ code: 'custom', message: 'Invalid transaction ownership or account.' });
      transactions.add(row.id);
    }
  });
export type LocalDocument = z.infer<typeof currentSchema>;
export type EncryptedMutation = {
  table: 'account_profiles' | 'transactions';
  id: string;
  accountId: string | null;
  revision: number;
  payload: Envelope | null;
  audit: Envelope;
  operationId: string;
  deleted: boolean;
  accountRevision: number | null;
  at: string;
};
export function emptyDocument(owner: string): LocalDocument {
  return {
    version: 2,
    owner,
    records: { accounts: [], transactions: [], audits: [] },
    preferences: null,
    archives: [],
  };
}
export function applyMutation(
  base: EncryptedRecords,
  operation: EncryptedMutation,
  owner: string,
): EncryptedRecords {
  const next: EncryptedRecords = {
    ...base,
    accounts: base.accounts.map((r) => ({ ...r })),
    transactions: base.transactions.map((r) => ({ ...r })),
    audits: [...base.audits],
  };
  const rows = operation.table === 'account_profiles' ? next.accounts : next.transactions,
    index = rows.findIndex((r) => r.id === operation.id),
    previous = rows[index];
  if ((previous?.revision || 0) !== operation.revision)
    throw new Error('The saved local revision changed. Refresh before editing.');
  if (operation.table === 'transactions') {
    const parent = next.accounts.find((r) => r.id === operation.accountId);
    if (!parent || parent.revision !== operation.accountRevision)
      throw new Error('The local ledger changed. Refresh before editing.');
    parent.revision++;
    if (previous && previous.account_id !== operation.accountId)
      throw new Error('Transaction account mismatch.');
  }
  if (operation.deleted) {
    if (!previous) throw new Error('This local record no longer exists.');
    rows.splice(index, 1);
    if (operation.table === 'account_profiles') {
      next.transactions = next.transactions.filter((r) => r.account_id !== operation.id);
    }
  } else {
    if (!operation.payload) throw new Error('An encrypted payload is required.');
    const row: EncryptedRecord = {
      id: operation.id,
      owner_id: owner,
      payload: operation.payload,
      revision: operation.revision + 1,
      created_at: previous?.created_at || operation.at,
      ...(operation.table === 'transactions' ? { account_id: operation.accountId! } : {}),
    };
    if (index < 0) rows.push(row);
    else rows[index] = row;
  }
  if (!next.audits.some((r) => r.id === operation.operationId))
    next.audits.push({
      id: operation.operationId,
      owner_id: owner,
      entity_id: operation.id,
      payload: operation.audit,
      created_at: operation.at,
    });
  return next;
}
