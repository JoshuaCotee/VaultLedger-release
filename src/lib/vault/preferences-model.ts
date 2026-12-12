import { z } from '@/lib/validation';
import { currencies } from '../ledger/currencies';
export const workspacePreferencesSchema = z
  .object({
    version: z.literal(1),
    name: z.string().trim().min(1, 'Enter your name.').max(60),
    currency: z.enum(currencies),
    appearance: z.enum(['system', 'light', 'dark']),
    // People whose money is kept in this vault, with the colour that marks their entries.
    people: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(60),
            color: z.string().regex(/^#[0-9a-f]{6}$/i),
          })
          .strict(),
      )
      .max(50)
      .optional(),
  })
  .strict();
export type WorkspacePreferences = z.infer<typeof workspacePreferencesSchema>;
