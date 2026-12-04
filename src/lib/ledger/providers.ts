import { z } from '@/lib/validation';
export const providerTypes = [
  'bank',
  'cash',
  'cashapp',
  'paypal',
  'stripe',
  'venmo',
  'wise',
  'mobile',
  'crypto',
  'other',
] as const;
export type ProviderType = (typeof providerTypes)[number];
export const providerSchema = z
  .object({
    type: z.enum(providerTypes),
    name: z.string().trim().max(60).default(''),
    logo: z
      .string()
      .max(180000)
      .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/)
      .nullable()
      .default(null),
    handle: z.string().max(160).default(''),
    email: z.string().max(160).default(''),
    phone: z.string().max(80).default(''),
    reference: z.string().max(160).default(''),
    notes: z.string().max(3000).default(''),
  })
  .strict();
export type ProviderData = z.infer<typeof providerSchema>;
export const providerOptions: [ProviderType, string][] = [
  ['bank', 'Bank'],
  ['cash', 'Cash'],
  ['cashapp', 'Cash App'],
  ['paypal', 'PayPal'],
  ['stripe', 'Stripe'],
  ['venmo', 'Venmo'],
  ['wise', 'Wise'],
  ['mobile', 'Mobile wallet'],
  ['crypto', 'Crypto wallet'],
  ['other', 'Other'],
];
export function providerName(provider?: ProviderData) {
  return provider?.type === 'other'
    ? provider.name || 'Other'
    : providerOptions.find((p) => p[0] === (provider?.type || 'bank'))?.[1] || 'Account';
}
export function emptyProvider(type: ProviderType = 'bank'): ProviderData {
  return { type, name: '', logo: null, handle: '', email: '', phone: '', reference: '', notes: '' };
}
export async function prepareLogo(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5_000_000)
    throw new Error('Choose a PNG, JPEG or WebP under 5 MB.');
  const bitmap = await createImageBitmap(file);
  try {
    if (!bitmap.width || !bitmap.height) throw new Error('Invalid image.');
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to read this image.');
    const ratio = Math.min(256 / bitmap.width, 256 / bitmap.height);
    const w = bitmap.width * ratio,
      h = bitmap.height * ratio;
    ctx.drawImage(bitmap, (256 - w) / 2, (256 - h) / 2, w, h);
    const data = canvas.toDataURL('image/webp', 0.85);
    if (data.length > 180000) throw new Error('Choose a smaller image.');
    return data;
  } finally {
    bitmap.close();
  }
}
