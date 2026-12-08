'use client';
import { useCallback } from 'react';
import { toast } from 'sonner';
import type { Transaction } from '@/lib/ledger/model';
import { today } from '@/lib/utils';
import { useVault } from '@/components/vault/context';
/** Turns a "to be received / to be paid" entry into a real one dated today. */
export function useSettle() {
  const v = useVault();
  return useCallback(
    async (t: Transaction) => {
      const account = v.accounts.find((a) => a.id === t.accountId);
      if (!account) throw new Error('Account not found.');
      await v.saveTransaction(
        {
          type: t.type,
          amount: t.amount,
          description: t.description,
          date: today(),
          reference: t.reference,
          notes: t.notes,
          createdAt: t.createdAt,
          updatedAt: new Date().toISOString(),
        },
        account,
        t,
      );
      toast.success(t.type === 'credit' ? 'Marked as received' : 'Marked as paid');
    },
    [v],
  );
}
