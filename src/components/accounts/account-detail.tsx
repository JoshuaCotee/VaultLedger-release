'use client';
import { savedMessage } from '@/lib/desktop/native';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Pencil,
  Archive,
  ArchiveRestore,
  Trash2,
  Copy,
  ChevronDown,
  ChevronUp,
  Scale,
  LockKeyhole,
} from 'lucide-react';
import { toast } from 'sonner';
import { useVault } from '@/components/vault/context';
import { PageHeader, MonthPicker } from '../layout/page';
import { ReportSummary } from '../dashboard/summary';
import { PrivateTransactionTable } from '../transactions/transaction-table';
import { EntriesDialog } from '../transactions/entries-dialog';
import { Button } from '../ui/button';
import { Badge, Confirm, Modal, Field, Input, Spinner } from '../ui/controls';
import { AccountForm } from './account-form';
import { AccountIcon } from './account-card';
import { AccountShares } from './account-shares';
import {
  balance,
  decimalMoney,
  displayMoney,
  monthRange,
  parseMoney,
  report,
} from '@/lib/ledger/calculate';
import { today } from '@/lib/utils';
import type { Account } from '@/lib/ledger/model';
import { providerName } from '@/lib/ledger/providers';
import { AmountInput } from '../ui/amount-input';
export function AccountDetail({ id }: { id: string }) {
  const v = useVault(),
    router = useRouter(),
    [month, setMonth] = useState(today().slice(0, 7)),
    [add, setAdd] = useState(false),
    [edit, setEdit] = useState(false),
    [reconcile, setReconcile] = useState(false),
    [bank, setBank] = useState(false);
  const account = v.accounts.find((a) => a.id === id);
  if (!account)
    return (
      <div className="standalone">
        <h1>Account unavailable</h1>
        <Link href="/accounts">Back to accounts</Link>
      </div>
    );
  const transactions = v.transactions.filter((t) => t.accountId === id),
    range = monthRange(month),
    r = report(account, transactions, range.from, range.to);
  const bankEntries =
    !account.provider || account.provider.type === 'bank'
      ? [
          ['Bank name', account.bank.name],
          ['Account holder', account.bank.holder],
          ['Account title', account.bank.title],
          ['Account number', account.bank.number],
          ['IBAN', account.bank.iban],
          ['Branch name', account.bank.branch],
          ['Routing / SWIFT code', account.bank.code],
          ['Account type', account.bank.type],
          ['Currency', account.currency],
          ['Notes', account.bank.notes],
        ]
      : [
          ['Type', providerName(account.provider)],
          ['Handle or ID', account.provider.handle],
          ['Email', account.provider.email],
          ['Phone', account.provider.phone],
          ['Reference', account.provider.reference],
          ['Notes', account.provider.notes],
        ];
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied to clipboard');
    } catch {
      toast.error('Clipboard access is unavailable. Select and copy the information manually.');
    }
  }
  async function archive() {
    try {
      const { id: _id, createdAt: _created, revision: _revision, ...data } = account!;
      await v.saveAccount({ ...data, archived: !account!.archived }, account);
      toast.success(account!.archived ? 'Account restored' : 'Account archived');
    } catch (e) {
      throw e;
    }
  }
  return (
    <>
      <Link href="/accounts" className="text-link back-link">
        All accounts
      </Link>
      <PageHeader
        title={account.name}
        description={
          (account.provider?.type === 'bank' || !account.provider
            ? account.bank.name || 'Bank'
            : providerName(account.provider)) +
          (account.person ? ` · ${account.person}'s money` : '')
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setEdit(true)}>
              <Pencil size={16} /> Edit account
            </Button>
            <Button disabled={account.archived} onClick={() => setAdd(true)}>
              <Plus size={17} /> New entry
            </Button>
          </>
        }
      />
      <section className="account-hero">
        <div className="account-hero-identity">
          <AccountIcon account={account} />
          <div>
            <span className="muted">Current balance</span>
            <strong>{displayMoney(balance(account, transactions), account.currency)}</strong>
          </div>
          <Badge>{account.archived ? 'Archived' : account.currency}</Badge>
        </div>
        <Button variant="secondary" disabled={account.archived} onClick={() => setReconcile(true)}>
          <Scale size={16} /> Reconcile balance
        </Button>
      </section>
      <AccountShares account={account} transactions={transactions} />
      <section className="card">
        <button className="bank-toggle" onClick={() => setBank(!bank)} aria-expanded={bank}>
          <span>
            <LockKeyhole size={17} /> Account details
          </span>
          {bank ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
        </button>
        {bank && (
          <>
            <div className="detail-list">
              {bankEntries.map(([label, value]) => (
                <div className="detail-row" key={label}>
                  <span>{label}</span>
                  <strong>{value || 'Not added'}</strong>
                  {value && (
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Copy ${label}`}
                      onClick={() => void copy(value)}
                    >
                      <Copy size={15} />
                    </Button>
                  )}
                </div>
              ))}
            </div>
            <footer className="card-footer">
              <Button
                variant="secondary"
                size="small"
                onClick={() =>
                  void copy(
                    bankEntries
                      .filter(([, value]) => value)
                      .map(([label, value]) => `${label}: ${value}`)
                      .join('\n'),
                  )
                }
              >
                <Copy size={15} /> Copy details
              </Button>
              <Button variant="ghost" size="small" onClick={() => setEdit(true)}>
                Edit details
              </Button>
            </footer>
          </>
        )}
      </section>
      <div className="section-heading">
        <div>
          <h2>Monthly ledger</h2>
          <p className="muted">{r.transactions.length} entries for this period</p>
        </div>
        <MonthPicker value={month} onChange={setMonth} />
      </div>
      <ReportSummary {...r} currency={account.currency} />
      <section className="card">
        <PrivateTransactionTable rows={r.transactions} showBalance />
      </section>
      <section className="card account-management">
        <header className="card-header">
          <div>
            <h2>Manage account</h2>
            <p className="muted">Archiving preserves the complete account history.</p>
          </div>
        </header>
        <div className="management-row">
          <div>
            <strong>{account.archived ? 'Restore this account' : 'Archive this account'}</strong>
            <p className="muted">
              {account.archived
                ? 'Return this account to your active workspace.'
                : 'Hide it from your overview without removing any records.'}
            </p>
          </div>
          <Confirm
            title={account.archived ? 'Restore this account?' : 'Archive this account?'}
            description={
              account.archived
                ? 'Return it to your accounts.'
                : 'Hide it from your overview. Records are kept.'
            }
            actionLabel={account.archived ? 'Restore' : 'Archive'}
            tone="warning"
            onConfirm={archive}
          >
            <Button variant="secondary" disabled={v.working}>
              {account.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}{' '}
              {account.archived ? 'Restore' : 'Archive'}
            </Button>
          </Confirm>
        </div>
        <div className="management-row">
          <div>
            <strong>Delete this account</strong>
            <p className="muted">Remove this account and its transactions.</p>
          </div>
          <Confirm
            title={`Delete ${account.name}?`}
            description={`This removes ${transactions.length} transaction(s). Change history is retained. Previously exported statements are unaffected.`}
            disabled={v.working}
            onConfirm={async () => {
              try {
                await v.deleteAccount(account);
                toast.success('Account deleted');
                router.push('/accounts');
              } catch (e) {
                throw e;
              }
            }}
          >
            <Button variant="destructive">
              <Trash2 size={16} /> Delete
            </Button>
          </Confirm>
        </div>
      </section>
      <AccountForm open={edit} onOpenChange={setEdit} account={account} />
      <EntriesDialog
        start={add ? { mode: 'new', accountId: id } : null}
        onClose={() => setAdd(false)}
      />
      <Modal
        open={reconcile}
        onOpenChange={setReconcile}
        title="Reconcile account balance"
        description="Record an adjustment with its reason. Your existing transactions are preserved."
      >
        <ReconcileForm account={account} onDone={() => setReconcile(false)} />
      </Modal>
    </>
  );
}
function ReconcileForm({ account, onDone }: { account: Account; onDone: () => void }) {
  const v = useVault(),
    [date, setDate] = useState(today()),
    [target, setTarget] = useState(
      decimalMoney(
        balance(
          account,
          v.transactions.filter((t) => t.accountId === account.id && t.date <= today()),
        ),
        account.currency,
      ),
    ),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false);
  const previous = balance(
    account,
    v.transactions.filter((t) => t.accountId === account.id && t.date <= date),
  );
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await v.reconcile(
            account,
            parseMoney(target, account.currency, true),
            date,
            reason.trim(),
          );
          toast.success(savedMessage('Balance reconciled'));
          onDone();
        } catch (e) {
          toast.error(e instanceof Error ? e.message : 'Unable to reconcile.');
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="modal-body form-stack">
        <div className="reconcile-previous">
          <span>Calculated balance on selected date</span>
          <strong>{displayMoney(previous, account.currency)}</strong>
        </div>
        <Field label="Reconciliation date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field label={`Actual balance (${account.currency})`}>
          <AmountInput
            value={target}
            onChange={setTarget}
            currency={account.currency}
            allowNegative
          />
        </Field>
        <Field label="Reason for adjustment">
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={240}
            required
            placeholder="e.g. Reconciled against bank statement"
          />
        </Field>
        <p className="hint">
          Adjustments are permanent audit entries. Add another adjustment if a correction is needed.
        </p>
      </div>
      <footer className="modal-footer">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || v.working}>
          {busy ? <Spinner /> : <Scale size={16} />} Record adjustment
        </Button>
      </footer>
    </form>
  );
}
