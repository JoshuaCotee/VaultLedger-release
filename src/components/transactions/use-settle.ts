'use client';
import { useCallback } from 'react';
import { toast } from 'sonner';
import type { Transaction } from '@/lib/ledger/model';
import { settleParts } from '@/lib/ledger/iou';
import { today } from '@/lib/utils';
import { useVault } from '@/components/vault/context';
/**
 * Turns a "to be received / to be paid" entry into a real one dated today.
 * A smaller `paid` amount settles part of it and leaves the rest pending.
 */
export function useSettle() {
  const v = useVault();
  return useCallback(
    async (t: Transaction, paid?: bigint, quiet = false) => {
      const account = v.accounts.find((a) => a.id === t.accountId);
      if (!account) throw new Error('Account not found.');
      const { settled, rest } = settleParts(t, paid, today());
      await v.saveTransaction(settled, account, t);
      if (rest) await v.saveTransaction(rest, account);
      if (!quiet)
        toast.success(
          rest
            ? 'Part settled, the rest is still open'
            : t.type === 'credit'
              ? 'Marked as received'
              : 'Marked as paid',
        );
    },
    [v],
  );
}
