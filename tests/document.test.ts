import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMutation,
  documentSchema,
  emptyDocument,
  type EncryptedMutation,
} from '../src/lib/local/document';
const owner = '71be43cb-3bd0-40c9-9524-366cd12fb743',
  account = 'b909d43a-21ce-4414-b3aa-cd87f7c98e39',
  transaction = 'a437bc83-4e68-401c-a53e-7f233f2791a7';
const envelope = {
  v: 1 as const,
  alg: 'A256GCM' as const,
  iv: 'AAAAAAAAAAAAAAAA',
  data: 'AAAAAAAAAAAAAAAAAAAAAAAA',
};
function mutation(
  table: 'account_profiles' | 'transactions',
  id: string,
  revision: number,
  parent: number | null = null,
): EncryptedMutation {
  return {
    table,
    id,
    revision,
    accountId: table === 'transactions' ? account : null,
    payload: envelope,
    audit: envelope,
    operationId: crypto.randomUUID(),
    deleted: false,
    accountRevision: parent,
    at: '2026-12-04T12:00:00.000Z',
  };
}
test('atomic local edits preserve revisions, audit and deletion cascades', () => {
  const original = emptyDocument(owner).records;
  const created = applyMutation(original, mutation('account_profiles', account, 0), owner);
  const credit = applyMutation(created, mutation('transactions', transaction, 0, 1), owner);
  assert.equal(original.accounts.length, 0);
  assert.equal(credit.accounts[0].revision, 2);
  assert.equal(credit.transactions.length, 1);
  assert.equal(credit.audits.length, 2);
  assert.throws(() => applyMutation(credit, mutation('transactions', transaction, 1, 1), owner));
  assert.equal(credit.accounts[0].revision, 2);
  const removed = applyMutation(
    credit,
    { ...mutation('account_profiles', account, 2), deleted: true, payload: null },
    owner,
  );
  assert.equal(removed.accounts.length, 0);
  assert.equal(removed.transactions.length, 0);
  assert.equal(removed.audits.length, 3);
});
test('2.0 snapshots upgrade without changing encrypted records or archives', () => {
  const records = applyMutation(
    emptyDocument(owner).records,
    mutation('account_profiles', account, 0),
    owner,
  );
  const archive = { opaque: 'retained encrypted history' };
  const previous = {
    version: 1,
    owner,
    base: { ...records, key: null, shares: [] },
    pending: [],
    preferences: envelope,
    archives: [archive],
    lastSyncedAt: null,
    conflict: null,
  };
  const current = documentSchema.parse(previous);
  assert.deepEqual(current.records, records);
  assert.deepEqual(current.archives, [archive]);
  assert.deepEqual(current.preferences, envelope);
  assert.equal(current.version, 2);
  assert.deepEqual(documentSchema.parse(JSON.parse(JSON.stringify(current))), current);
  assert.equal(documentSchema.safeParse({ ...previous, pending: [{}] }).success, false);
  assert.equal(
    documentSchema.safeParse({
      ...previous,
      base: { ...previous.base, key: { wrapped_key: 'old' } },
    }).success,
    false,
  );
});
test('documents reject mixed ownership, duplicate records and orphan transactions', () => {
  const doc = emptyDocument(owner);
  doc.records = applyMutation(doc.records, mutation('account_profiles', account, 0), owner);
  doc.records = applyMutation(doc.records, mutation('transactions', transaction, 0, 1), owner);
  assert.ok(documentSchema.safeParse(doc).success);
  for (const edit of [
    (copy: typeof doc) => {
      copy.records.accounts[0].owner_id = crypto.randomUUID();
    },
    (copy: typeof doc) => {
      copy.records.accounts.push(copy.records.accounts[0]);
    },
    (copy: typeof doc) => {
      copy.records.transactions[0].owner_id = crypto.randomUUID();
    },
    (copy: typeof doc) => {
      copy.records.transactions.push(copy.records.transactions[0]);
    },
    (copy: typeof doc) => {
      copy.records.transactions[0].account_id = crypto.randomUUID();
    },
  ]) {
    const copy = structuredClone(doc);
    edit(copy);
    assert.equal(documentSchema.safeParse(copy).success, false);
  }
});
