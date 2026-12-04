import { z } from '@/lib/validation';

export const envelopeSchema = z
  .object({
    v: z.literal(1),
    alg: z.literal('A256GCM'),
    iv: z.string().min(16).max(16),
    data: z.string().min(24).max(4_000_000),
  })
  .strict();
export type Envelope = z.infer<typeof envelopeSchema>;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
export function base64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
export function unbase64(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(value) || value.length % 4)
    throw new Error('Invalid encrypted data.');
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}
export async function importKey(bytes: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function seal(key: CryptoKey, value: unknown, context: string): Promise<Envelope> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = encoder.encode(JSON.stringify(value));
  try {
    const data = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: encoder.encode(context), tagLength: 128 },
      key,
      plain,
    );
    return { v: 1, alg: 'A256GCM', iv: base64(iv), data: base64(new Uint8Array(data)) };
  } finally {
    plain.fill(0);
  }
}
export async function open(key: CryptoKey, envelope: unknown, context: string): Promise<unknown> {
  const parsed = envelopeSchema.parse(envelope);
  const iv = unbase64(parsed.iv);
  if (iv.length !== 12) throw new Error('Invalid encrypted data.');
  let plain: Uint8Array<ArrayBuffer> | undefined;
  try {
    plain = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv, additionalData: encoder.encode(context), tagLength: 128 },
        key,
        unbase64(parsed.data),
      ),
    );
    return JSON.parse(decoder.decode(plain)) as unknown;
  } catch {
    throw new Error('Unable to decrypt this record. Its key or data may be damaged.');
  } finally {
    plain?.fill(0);
  }
}
export function recordContext(owner: string, table: string, id: string): string {
  return `vaultledger/v1/${owner}/${table}/${id}`;
}
