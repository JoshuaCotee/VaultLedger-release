import test from 'node:test';
import assert from 'node:assert/strict';
import {
  importKey,
  seal,
  open,
  base64,
  unbase64,
  recordContext,
} from '../src/lib/encryption/crypto';
async function key() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  try {
    return await importKey(bytes);
  } finally {
    bytes.fill(0);
  }
}
test('record keys are non-extractable and independent', async () => {
  const first = await key(),
    second = await key(),
    value = { amount: '12345', privateName: 'Private account' };
  const encrypted = await seal(first, value, 'record');
  assert.ok(!JSON.stringify(encrypted).includes('Private account'));
  assert.deepEqual(await open(first, encrypted, 'record'), value);
  await assert.rejects(() => open(second, encrypted, 'record'));
  assert.equal(first.extractable, false);
  await assert.rejects(() => crypto.subtle.exportKey('raw', first));
});
test('record tampering, context substitution and malformed envelopes fail', async () => {
  const master = await key(),
    context = recordContext('owner', 'transactions', 'record');
  const records = await Promise.all(
    Array.from({ length: 150 }, () => seal(master, { amount: '123' }, context)),
  );
  assert.equal(new Set(records.map((record) => record.iv)).size, 150);
  const changed = { ...records[0] },
    bytes = unbase64(changed.data);
  bytes[0] ^= 1;
  changed.data = base64(bytes);
  await assert.rejects(() => open(master, changed, context));
  await assert.rejects(() =>
    open(master, records[0], recordContext('other', 'transactions', 'record')),
  );
  await assert.rejects(() => open(master, { ...records[0], v: 2 }, context));
  assert.throws(() => unbase64('not base64'));
});
