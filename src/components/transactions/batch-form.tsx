'use client';
import { useState } from 'react';
import { Plus, Copy, Trash2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { today } from '@/lib/utils';
import { batchEntries, pasteRows, type BatchRow } from '@/lib/ledger/batch';
import { useVault } from '../vault/context';
import { fromOption, ME, people, personOf, toOption } from '@/lib/ledger/people';
import { Button } from '../ui/button';
import { AmountInput } from '../ui/amount-input';
import {
  Confirm,
  Field,
  Input,
  Select,
  Modal,
  Textarea,
  Spinner,
  DiscardButton,
} from '../ui/controls';
const blank = (date = today()): BatchRow => ({
  id: crypto.randomUUID(),
  date,
  type: 'credit',
  amount: '',
  description: '',
});
export function BatchForm({
  open,
  onOpenChange,
  accountId,
}: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
  accountId?: string;
}) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Bulk entry" wide confirmDiscard>
      <BatchFields
        key={accountId || 'new'}
        accountId={accountId}
        onDone={() => onOpenChange(false)}
      />
    </Modal>
  );
}
function BatchFields({ accountId, onDone }: { accountId?: string; onDone: () => void }) {
  const v = useVault(),
    accounts = v.accounts.filter((a) => !a.archived);
  const [account, setAccount] = useState(accountId || accounts[0]?.id || ''),
    [rows, setRows] = useState<BatchRow[]>([blank()]),
    [paste, setPaste] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const selected = accounts.find((a) => a.id === account),
    others = people(v.accounts, v.transactions),
    me = v.preferences?.name.trim().split(/\s+/)[0];
  const rowPerson = (row: BatchRow) => {
    const p = row.person ?? (selected ? personOf(selected) : '');
    return others.find((o) => o.toLowerCase() === p.toLowerCase()) ?? p;
  };
  function update(id: string, values: Partial<BatchRow>) {
    setRows((all) => all.map((row) => (row.id === id ? { ...row, ...values } : row)));
  }
  async function save(again = false) {
    setError('');
    setBusy(true);
    try {
      if (!selected || !v.saveBatch) throw new Error('Choose an account.');
      await v.saveBatch(batchEntries(rows, selected.currency), selected);
      toast.success(`${rows.length} entries saved`);
      if (again) setRows([blank(rows.at(-1)?.date)]);
      else onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save entries.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="batch-toolbar">
        <Field label="Account">
          <Select value={account} onChange={(e) => setAccount(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.person ? `${a.person}: ` : ''}
                {a.name} · {a.currency}
              </option>
            ))}
          </Select>
        </Field>
        <p className="hint">
          All rows save together. Duplicate a row to repeat it on another date.
        </p>
      </div>
      <div className="batch-rows">
        {rows.map((row, i) => (
          <div className="batch-row" key={row.id}>
            <div className="batch-row-heading">
              <strong>Entry {i + 1}</strong>
              <div>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  aria-label={`Duplicate entry ${i + 1}`}
                  disabled={rows.length >= 250}
                  onClick={() => setRows((all) => [...all, { ...row, id: crypto.randomUUID() }])}
                >
                  <Copy size={15} />
                </Button>
                <Confirm
                  title="Remove this entry?"
                  description="This unsaved row will be discarded."
                  actionLabel="Remove entry"
                  onConfirm={async () => setRows((all) => all.filter((item) => item.id !== row.id))}
                >
                  <Button
                    variant="destructive"
                    size="icon"
                    aria-label={`Remove entry ${i + 1}`}
                    disabled={rows.length === 1}
                  >
                    <Trash2 size={15} />
                  </Button>
                </Confirm>
              </div>
            </div>
            <div className="form-grid">
              <Field label="Date">
                <Input
                  type="date"
                  value={row.date}
                  onChange={(e) => update(row.id, { date: e.target.value })}
                />
              </Field>
              <Field label="Type">
                <Select
                  value={row.type}
                  onChange={(e) => update(row.id, { type: e.target.value as 'credit' | 'debit' })}
                >
                  <option value="credit">Received</option>
                  <option value="debit">Paid</option>
                </Select>
              </Field>
              <Field label="Amount">
                <AmountInput
                  value={row.amount}
                  onChange={(amount) => update(row.id, { amount })}
                  currency={selected?.currency || 'USD'}
                />
              </Field>
              <Field label="Description">
                <Input
                  maxLength={240}
                  value={row.description}
                  onChange={(e) => update(row.id, { description: e.target.value })}
                />
              </Field>
              <Field label="Whose money">
                <Select
                  value={toOption(rowPerson(row))}
                  onChange={(e) => {
                    const next = fromOption(e.target.value);
                    update(row.id, {
                      person:
                        selected && next.toLowerCase() === personOf(selected).toLowerCase()
                          ? undefined
                          : next,
                    });
                  }}
                >
                  <option value={ME}>{me ? `${me} (you)` : 'You'}</option>
                  {[...new Set([...others, ...(rowPerson(row) ? [rowPerson(row)] : [])])].map(
                    (p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ),
                  )}
                </Select>
              </Field>
            </div>
          </div>
        ))}
      </div>
      <div className="batch-toolbar form-stack">
        <Button
          type="button"
          variant="secondary"
          disabled={rows.length >= 250}
          onClick={() => setRows((all) => [...all, blank(all.at(-1)?.date)])}
        >
          <Plus size={16} />
          Add row
        </Button>
        <Field
          label="Paste from a spreadsheet"
          hint="Columns: date (YYYY-MM-DD), received/paid (or credit/debit), amount, description, and optionally whose money it is. No header row."
        >
          <Textarea
            rows={3}
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            placeholder={'2026-12-01\tcredit\t100.00\tSalary'}
          />
        </Field>
        <Button
          type="button"
          variant="info"
          disabled={!paste.trim()}
          onClick={() => {
            try {
              const added = pasteRows(paste),
                existing = rows.filter((r) => r.amount || r.description);
              if (existing.length + added.length > 250) throw new Error('Use up to 250 entries.');
              setRows([...existing, ...added]);
              setPaste('');
              setError('');
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Check the pasted rows.');
            }
          }}
        >
          Add pasted rows
        </Button>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
      <footer className="modal-footer">
        <DiscardButton onDiscard={onDone} disabled={busy} />
        <Button variant="info" disabled={busy} onClick={() => void save(true)}>
          Save and continue
        </Button>
        <Button disabled={busy || v.working} onClick={() => void save()}>
          {busy ? <Spinner /> : <Save size={16} />}Save {rows.length} entries
        </Button>
      </footer>
    </>
  );
}
