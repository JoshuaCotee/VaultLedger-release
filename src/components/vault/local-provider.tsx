'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { VaultContext } from './context';
import { native } from '@/lib/desktop/native';
import {
  readLocal,
  writeLocal,
  decryptRecords,
  prepareOperation,
  type LocalSnapshot,
} from '@/lib/local/repository';
import { applyMutation } from '@/lib/local/document';
import { recordContext, open, seal } from '@/lib/encryption/crypto';
import {
  accountSchema,
  transactionSchema,
  type Account,
  type AccountData,
  type Transaction,
  type TransactionData,
} from '@/lib/ledger/model';
import {
  workspacePreferencesSchema,
  type WorkspacePreferences,
} from '@/lib/vault/preferences-model';
import { balance } from '@/lib/ledger/calculate';
import { useVaultLock } from '@/hooks/use-vault-lock';
import { Onboarding } from './onboarding';
import { Spinner } from '../ui/controls';
export function LocalVaultProvider({
  owner,
  vaultKey,
  onLock,
  children,
}: {
  owner: string;
  vaultKey: CryptoKey;
  onLock: () => void;
  children: React.ReactNode;
}) {
  const [snapshot, setSnapshot] = useState<LocalSnapshot>(),
    [accounts, setAccounts] = useState<Account[]>([]),
    [transactions, setTransactions] = useState<Transaction[]>([]),
    [preferences, setPreferences] = useState<WorkspacePreferences | null>(null),
    [working, setWorking] = useState(false),
    [error, setError] = useState('');
  const writing = useRef(false),
    active = useRef(true),
    current = useRef<LocalSnapshot | undefined>(undefined);
  const lock = useCallback(() => {
    active.current = false;
    setAccounts([]);
    setTransactions([]);
    setPreferences(null);
    void native('local_lock');
    onLock();
  }, [onLock]);
  useVaultLock(true, lock);
  const apply = useCallback(
    async (next: LocalSnapshot) => {
      const records = await decryptRecords(next.database, vaultKey);
      const pref = next.database.preferences
        ? workspacePreferencesSchema.parse(
            await open(
              vaultKey,
              next.database.preferences,
              recordContext(owner, 'preferences', owner),
            ),
          )
        : null;
      if (!active.current) return;
      current.current = next;
      setSnapshot(next);
      setAccounts(records.accounts);
      setTransactions(records.transactions);
      setPreferences(pref);
    },
    [vaultKey, owner],
  );
  useEffect(() => {
    active.current = true;
    void readLocal()
      .then(apply)
      .catch(() => setError('Unable to open this vault.'));
    return () => {
      active.current = false;
    };
  }, [apply]);
  async function change(update: (draft: LocalSnapshot) => Promise<void>) {
    if (writing.current || !current.current) throw new Error('Wait for the current save.');
    writing.current = true;
    setWorking(true);
    try {
      const draft = structuredClone(current.current);
      await update(draft);
      const saved = await writeLocal(draft);
      await apply(saved);
    } finally {
      writing.current = false;
      setWorking(false);
    }
  }
  async function saveAccount(data: AccountData, previous?: Account) {
    await change(async (draft) => {
      const parsed = accountSchema.parse(data);
      if (
        previous &&
        transactions.some((t) => t.accountId === previous.id) &&
        (parsed.currency !== previous.currency || parsed.openingBalance !== previous.openingBalance)
      )
        throw new Error('Currency and opening balance are fixed after the first entry.');
      draft.database.records = applyMutation(
        draft.database.records,
        await prepareOperation(
          vaultKey,
          owner,
          'account_profiles',
          previous?.id || crypto.randomUUID(),
          previous?.revision || 0,
          parsed,
          previous || null,
        ),
        owner,
      );
    });
  }
  async function saveTransaction(data: TransactionData, account: Account, previous?: Transaction) {
    await saveBatch([data], account, previous);
  }
  async function saveBatch(entries: TransactionData[], account: Account, previous?: Transaction) {
    if (account.archived) throw new Error('Restore this account first.');
    if (previous?.type === 'adjustment')
      throw new Error('Add a new adjustment to correct reconciliation history.');
    await change(async (draft) => {
      let parent = draft.database.records.accounts.find((a) => a.id === account.id);
      if (!parent) throw new Error('Account not found.');
      for (const entry of entries) {
        const value = transactionSchema.parse(entry);
        draft.database.records = applyMutation(
          draft.database.records,
          await prepareOperation(
            vaultKey,
            owner,
            'transactions',
            previous?.id || crypto.randomUUID(),
            previous?.revision || 0,
            value,
            previous || null,
            { ...account, revision: parent.revision },
          ),
          owner,
        );
        parent = draft.database.records.accounts.find((a) => a.id === account.id)!;
      }
    });
  }
  async function deleteTransaction(transaction: Transaction) {
    if (transaction.type === 'adjustment')
      throw new Error('Keep reconciliation history. Add a correction instead.');
    const account = accounts.find((a) => a.id === transaction.accountId)!;
    await change(async (draft) => {
      draft.database.records = applyMutation(
        draft.database.records,
        await prepareOperation(
          vaultKey,
          owner,
          'transactions',
          transaction.id,
          transaction.revision,
          null,
          transaction,
          account,
        ),
        owner,
      );
    });
  }
  async function deleteAccount(account: Account) {
    await change(async (draft) => {
      draft.database.records = applyMutation(
        draft.database.records,
        await prepareOperation(
          vaultKey,
          owner,
          'account_profiles',
          account.id,
          account.revision,
          null,
          { account, transactions: transactions.filter((t) => t.accountId === account.id) },
        ),
        owner,
      );
    });
  }
  async function reconcile(account: Account, target: string, date: string, reason: string) {
    const previous = balance(
        account,
        transactions.filter((t) => t.accountId === account.id && t.date <= date),
      ),
      amount = (BigInt(target) - BigInt(previous)).toString();
    if (amount === '0') throw new Error('Balance already matches.');
    const at = new Date().toISOString();
    await saveTransaction(
      {
        type: 'adjustment',
        amount,
        date,
        description: reason,
        reference: '',
        notes: '',
        createdAt: at,
        updatedAt: at,
        reconciliation: { previousBalance: previous, newBalance: target },
      },
      account,
    );
  }
  if (error)
    return (
      <div className="standalone">
        <h1>{error}</h1>
        <button onClick={lock}>Lock vault</button>
      </div>
    );
  if (!snapshot)
    return (
      <div className="loading-panel">
        <Spinner />
        Opening vault…
      </div>
    );
  return (
    <VaultContext.Provider
      value={{
        owner,
        accounts,
        transactions,
        preferences,
        working,
        lock,
        refresh: async () => apply(await readLocal()),
        saveAccount,
        deleteAccount,
        saveTransaction,
        saveBatch,
        deleteTransaction,
        reconcile,
        savePreferences: async (value) =>
          change(async (draft) => {
            draft.database.preferences = await seal(
              vaultKey,
              workspacePreferencesSchema.parse(value),
              recordContext(owner, 'preferences', owner),
            );
            localStorage.setItem('vaultledger.currency', value.currency);
          }),
        history: async () =>
          Promise.all(
            snapshot.database.records.audits
              .slice(-100)
              .reverse()
              .map(async (row) => ({
                at: row.created_at,
                event: await open(
                  vaultKey,
                  row.payload,
                  recordContext(owner, 'audit_logs', String(row.id)),
                ),
              })),
          ),
        local: true,
      }}
    >
      {preferences ? children : <Onboarding />}
    </VaultContext.Provider>
  );
}
