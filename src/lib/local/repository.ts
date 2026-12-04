import { native } from '../desktop/native';
import { documentSchema, type LocalDocument, type EncryptedMutation } from './document';
import { open, seal, recordContext } from '../encryption/crypto';
import {
  accountSchema,
  transactionSchema,
  type Account,
  type AccountData,
  type TransactionData,
} from '../ledger/model';
export type LocalSnapshot = { revision: number; database: LocalDocument };
export async function readLocal(): Promise<LocalSnapshot> {
  const result = await native<{ revision: number; payload: unknown }>('local_read');
  return { revision: result.revision, database: documentSchema.parse(result.payload) };
}
export async function writeLocal(snapshot: LocalSnapshot) {
  const revision = await native<number>('local_write', {
    revision: snapshot.revision,
    payload: snapshot.database,
  });
  return { revision, database: snapshot.database };
}
export async function decryptRecords(database: LocalDocument, key: CryptoKey) {
  const base = database.records,
    owner = database.owner;
  return {
    accounts: await Promise.all(
      base.accounts.map(async (row) => ({
        ...accountSchema.parse(
          await open(key, row.payload, recordContext(owner, 'account_profiles', row.id)),
        ),
        id: row.id,
        revision: row.revision,
        createdAt: row.created_at,
      })),
    ),
    transactions: await Promise.all(
      base.transactions.map(async (row) => ({
        ...transactionSchema.parse(
          await open(key, row.payload, recordContext(owner, 'transactions', row.id)),
        ),
        id: row.id,
        accountId: row.account_id!,
        revision: row.revision,
      })),
    ),
  };
}
export async function prepareOperation(
  key: CryptoKey,
  owner: string,
  table: 'account_profiles' | 'transactions',
  id: string,
  revision: number,
  next: AccountData | TransactionData | null,
  previous: unknown,
  account?: Account,
): Promise<EncryptedMutation> {
  const operation = crypto.randomUUID(),
    at = new Date().toISOString();
  return {
    table: table,
    id: id,
    revision: revision,
    payload: next ? await seal(key, next, recordContext(owner, table, id)) : null,
    audit: await seal(
      key,
      {
        action: next ? (revision ? 'update' : 'create') : 'delete',
        entity: table,
        previous,
        next,
        at,
      },
      recordContext(owner, 'audit_logs', operation),
    ),
    operationId: operation,
    accountId: account?.id || null,
    accountRevision: account?.revision || null,
    deleted: !next,
    at: at,
  };
}
