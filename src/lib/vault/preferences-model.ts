import { z } from '@/lib/validation';
import { currencies } from '../ledger/currencies';
export const workspacePreferencesSchema = z
  .object({
    version: z.literal(1),
    name: z.string().trim().min(1, 'Enter your name.').max(60),
    currency: z.enum(currencies),
    appearance: z.enum(['system', 'light', 'dark']),
  })
  .strict();
export type WorkspacePreferences = z.infer<typeof workspacePreferencesSchema>;
