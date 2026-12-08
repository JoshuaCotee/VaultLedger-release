'use client';
import { useState } from 'react';
import { Download, FolderOpen } from 'lucide-react';
import { toast } from 'sonner';
import { native } from '@/lib/desktop/native';
import { snapshotSchema, emptyBank, type Snapshot } from '@/lib/ledger/model';
import { monthRange, report, displayMoney } from '@/lib/ledger/calculate';
import { today } from '@/lib/utils';
import { useVault } from '../vault/context';
import { PageHeader } from '../layout/page';
import { Button } from '../ui/button';
import { Confirm, Field, Input, Select, Spinner } from '../ui/controls';
import { TransactionTable } from '../transactions/transaction-table';
export function LocalSharing() {
  const v = useVault(),
    range = monthRange(today().slice(0, 7));
  const [accountId, setAccountId] = useState(v.accounts[0]?.id || ''),
    [from, setFrom] = useState(range.from),
    [to, setTo] = useState(range.to),
    [busy, setBusy] = useState(false),
    [snapshot, setSnapshot] = useState<Snapshot>();
  async function save() {
    const account = v.accounts.find((a) => a.id === accountId);
    if (!account) throw new Error('Choose an account.');
    const result = report(account, v.transactions, from, to);
    const value = snapshotSchema.parse({
      version: 1,
      generatedAt: new Date().toISOString(),
      accountName: account.name,
      currency: account.currency,
      from,
      to,
      openingBalance: result.opening,
      transactions: result.transactions.map((t) => ({
        id: t.id,
        data: {
          type: t.type,
          amount: t.amount,
          date: t.date,
          description: t.description,
          reference: t.reference,
          notes: t.notes,
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
          ...(t.reconciliation ? { reconciliation: t.reconciliation } : {}),
        },
      })),
    });
    if (await native<boolean>('share_export', { snapshot: value }))
      toast.success('Statement and key saved');
  }
  return (
    <>
      <PageHeader
        title="Share files"
        actions={
          <Button
            variant="secondary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const value = await native<unknown>('share_import');
                if (value) setSnapshot(snapshotSchema.parse(value));
              } catch (e) {
                toast.error(e instanceof Error ? e.message : String(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? <Spinner /> : <FolderOpen size={17} />}Open statement
          </Button>
        }
      />
      <section className="card">
        <header className="card-header">
          <h2>Create a statement</h2>
        </header>
        <div className="settings-body form-grid">
          <div className="span-2">
            <Field label="Account">
              <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {v.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="From">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="To">
            <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </Field>
          <p className="hint span-2">
            Saves an encrypted statement and a separate key. Send the key separately. Saved files
            cannot be revoked.
          </p>
        </div>
        <footer className="modal-footer">
          <Confirm
            title="Share this statement?"
            description="The recipient can read the selected transactions with the statement and its key. Bank details are excluded."
            tone="default"
            actionLabel="Save files"
            onConfirm={save}
          >
            <Button disabled={!accountId || !from || !to || from > to}>
              <Download size={17} />
              Save statement
            </Button>
          </Confirm>
        </footer>
      </section>
      {snapshot && (
        <section className="card">
          <header className="card-header">
            <div>
              <h2>{snapshot.accountName}</h2>
              <p className="muted">
                {snapshot.from} – {snapshot.to} · Opening{' '}
                {displayMoney(snapshot.openingBalance, snapshot.currency)}
              </p>
            </div>
            <Button variant="secondary" size="small" onClick={() => setSnapshot(undefined)}>
              Close statement
            </Button>
          </header>
          <TransactionTable
            rows={snapshot.transactions.map((t) => ({
              ...t.data,
              id: t.id,
              accountId: 'shared',
              revision: 1,
            }))}
            accounts={[
              {
                id: 'shared',
                name: snapshot.accountName,
                currency: snapshot.currency,
                openingBalance: snapshot.openingBalance,
                archived: false,
                color: 'slate',
                icon: 'bank',
                bank: emptyBank,
                revision: 1,
                createdAt: snapshot.generatedAt,
              },
            ]}
            readOnly
          />
        </section>
      )}
    </>
  );
}
