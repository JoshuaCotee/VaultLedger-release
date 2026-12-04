'use client';
import { createContext, useContext } from 'react';
import type { Account, AccountData, Transaction, TransactionData } from '@/lib/ledger/model';
import type { WorkspacePreferences } from '@/lib/vault/preferences-model';
export type VaultContextValue = {
  owner: string;
  accounts: Account[];
  transactions: Transaction[];
  working: boolean;
  local?: boolean;
  saveBatch?: (entries: TransactionData[], account: Account) => Promise<void>;
  preferences: WorkspacePreferences | null;
  savePreferences: (preferences: WorkspacePreferences) => Promise<void>;
  lock: () => void;
  refresh: () => Promise<void>;
  saveAccount: (data: AccountData, previous?: Account) => Promise<void>;
  deleteAccount: (account: Account) => Promise<void>;
  saveTransaction: (
    data: TransactionData,
    account: Account,
    previous?: Transaction,
  ) => Promise<void>;
  deleteTransaction: (transaction: Transaction) => Promise<void>;
  reconcile: (account: Account, target: string, date: string, reason: string) => Promise<void>;
  history: () => Promise<unknown[]>;
};
export const VaultContext = createContext<VaultContextValue | null>(null);
export function useVault() {
  const value = useContext(VaultContext);
  if (!value) throw new Error('Unlock the vault first.');
  return value;
}
