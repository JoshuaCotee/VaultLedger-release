'use client';
import { useEffect, useRef, useState } from 'react';
import { ClipboardPaste, Copy, NotebookPen, Plus, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useVault } from '@/components/vault/context';
import type { Account, Transaction, TransactionData } from '@/lib/ledger/model';
import { transactionSchema } from '@/lib/ledger/model';
import { decimalMoney, parseMoney } from '@/lib/ledger/calculate';
import { pasteRows } from '@/lib/ledger/batch';
import { isMacOS } from '@/lib/desktop/native';
import { iouFor } from '@/lib/ledger/iou';
import {
  entryPerson,
  fromOption,
  ME,
  people,
  personOf,
  personRow,
  toOption,
} from '@/lib/ledger/people';
import { addDays, today } from '@/lib/utils';
import { Button } from '../ui/button';
import { Checkbox, DiscardButton, Modal, Select, Spinner, Textarea } from '../ui/controls';
import { AmountInput } from '../ui/amount-input';
import { AccountForm } from '../accounts/account-form';
/** One editable line in the entries sheet. */
type Row = {
  key: string;
  original?: Transaction;
  accountId: string;
  person: string;
  type: 'credit' | 'debit';
  amount: string;
  date: string;
  description: string;
  pending: boolean;
  paidFor: string;
  reference: string;
  notes: string;
  /** Whether the Reference and Notes fields are open under the row. */
  more: boolean;
};
export type EntriesStart =
  | { mode: 'new'; type?: 'credit' | 'debit'; pending?: boolean; accountId?: string }
  | { mode: 'edit'; entries: Transaction[] };
const MAX_ROWS = 250;
const isBlank = (r: Row) =>
  !r.original &&
  !r.amount.trim() &&
  !r.description.trim() &&
  !r.reference.trim() &&
  !r.notes.trim();
/**
 * The one place to add and edit entries. It works like a small spreadsheet:
 * a row per entry, Enter moves to the next row (adding one at the end), and
 * the footer saves them all.
 */
export function EntriesDialog({
  start,
  onClose,
}: {
  start: EntriesStart | null;
  onClose: () => void;
}) {
  return start ? (
    <EntriesSheet key={JSON.stringify(keyOf(start))} start={start} onClose={onClose} />
  ) : null;
}
function keyOf(start: EntriesStart) {
  return start.mode === 'edit' ? start.entries.map((t) => t.id) : start;
}
function EntriesSheet({ start, onClose }: { start: EntriesStart; onClose: () => void }) {
  const v = useVault(),
    accounts = v.accounts.filter((a) => !a.archived),
    [creating, setCreating] = useState(false),
    others = people(v.accounts, v.transactions),
    me = v.preferences?.name.trim().split(/\s+/)[0],
    sheet = useRef<HTMLDivElement>(null);
  const accountOf = (id: string) => v.accounts.find((a) => a.id === id);
  // Rows started before any account existed use the first one once it does.
  const fallbackId = accounts[0]?.id || '';
  const blank = (from?: Partial<Row>): Row => {
    const account =
      accountOf(from?.accountId || (start.mode === 'new' ? start.accountId || '' : '')) ||
      accounts[0];
    const person = from?.person ?? (account ? personOf(account) : '');
    return {
      key: crypto.randomUUID(),
      accountId: account?.id || '',
      person,
      type: from?.type || (start.mode === 'new' ? start.type || 'credit' : 'credit'),
      amount: '',
      date: from?.date || today(),
      description: '',
      pending: from?.pending ?? (start.mode === 'new' ? !!start.pending : false),
      paidFor: person,
      reference: '',
      notes: '',
      more: false,
    };
  };
  const [rows, setRows] = useState<Row[]>(() =>
    start.mode === 'edit'
      ? start.entries
          .filter((t) => t.type !== 'adjustment')
          .map((t) => {
            const account = accountOf(t.accountId),
              person = entryPerson(t, account);
            return {
              key: t.id,
              original: t,
              accountId: t.accountId,
              person,
              type: t.type === 'debit' ? 'debit' : 'credit',
              amount: account ? decimalMoney(t.amount, account.currency) : '',
              date: t.date,
              description: t.description,
              pending: t.status === 'pending',
              paidFor: t.paidFor ?? person,
              reference: t.reference,
              notes: t.notes,
              more: Boolean(start.entries.length === 1 && (t.reference || t.notes)),
            };
          })
      : [blank()],
  );
  const [paste, setPaste] = useState(''),
    [pasting, setPasting] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false);
  const editing = start.mode === 'edit',
    filled = rows.filter((r) => !isBlank(r));
  function update(key: string, values: Partial<Row>) {
    setDirty(true);
    setRows((all) =>
      all.map((row) => {
        if (row.key !== key) return row;
        const next = { ...row, ...values };
        // A new account brings its own person, unless the row had been changed by hand.
        if (values.accountId && values.accountId !== row.accountId) {
          const before = accountOf(row.accountId),
            after = accountOf(values.accountId);
          if (after && (!before || row.person === personOf(before))) {
            next.person = personOf(after);
            if (row.paidFor === row.person) next.paidFor = next.person;
          }
        }
        // "Who was it for" follows "whose money" until it is set to someone else.
        if (values.person !== undefined && row.paidFor === row.person) next.paidFor = next.person;
        return next;
      }),
    );
  }
  // The row to focus once it has rendered (a new row does not exist yet).
  const focusNext = useRef<number | null>(null);
  useEffect(() => {
    if (focusNext.current === null) return;
    const input = sheet.current?.querySelectorAll<HTMLInputElement>(
      '.entry-row input[name^="amount"]',
    )[focusNext.current];
    if (input) {
      input.focus();
      focusNext.current = null;
    }
  });
  function focusRow(index: number) {
    focusNext.current = index;
    const input = sheet.current?.querySelectorAll<HTMLInputElement>(
      '.entry-row input[name^="amount"]',
    )[index];
    if (input) {
      input.focus();
      focusNext.current = null;
    }
  }
  function addRow(after?: Row) {
    if (rows.length >= MAX_ROWS) return;
    setDirty(true);
    setRows((all) => [
      ...all,
      blank(
        after && {
          accountId: after.accountId,
          person: after.person,
          type: after.type,
          date: after.date,
          pending: after.pending,
        },
      ),
    ]);
    focusRow(rows.length);
  }
  function onEnter(e: React.KeyboardEvent, index: number) {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) return void save();
    if (index === rows.length - 1) {
      if (!editing) addRow(rows[index]);
    } else focusRow(index + 1);
  }
  function build(row: Row, index: number, account: Account): TransactionData {
    const now = new Date().toISOString(),
      person = row.person.trim(),
      own = person.toLowerCase() === personOf(account).toLowerCase(),
      paidFor = row.paidFor.trim(),
      forOther =
        row.type === 'debit' && !row.pending && paidFor.toLowerCase() !== person.toLowerCase();
    const o = row.original;
    const result = transactionSchema.safeParse({
      type: row.type,
      ...(row.pending ? { status: 'pending' } : {}),
      ...(own ? {} : { person }),
      ...(o?.move ? { move: true } : {}),
      ...(forOther ? { paidFor } : {}),
      ...(o?.owedBy !== undefined ? { owedBy: o.owedBy } : {}),
      amount: parseMoney(row.amount, account.currency),
      date: row.date,
      description: row.description,
      reference: row.reference.trim(),
      notes: row.notes,
      createdAt: o?.createdAt || now,
      updatedAt: now,
    });
    if (!result.success)
      throw new Error(
        `Row ${index + 1}: ${result.error.issues[0]?.message || 'Check the values.'}`.replace(
          /^Row (\d+): String must contain at least 1 character\(s\)$/,
          'Row $1: add a description.',
        ),
      );
    return result.data;
  }
  async function save() {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      if (!filled.length) throw new Error('Fill in at least one row.');
      const created = new Map<string, { account: Account; entries: TransactionData[] }>(),
        changed: { data: TransactionData; account: Account; previous: Transaction }[] = [];
      rows.forEach((row, index) => {
        if (isBlank(row)) return;
        const account = accountOf(row.accountId || fallbackId);
        if (!account) throw new Error(`Row ${index + 1}: choose an account.`);
        let data: TransactionData;
        try {
          data = build(row, index, account);
        } catch (e) {
          throw new Error(
            e instanceof Error && e.message.startsWith('Row')
              ? e.message
              : `Row ${index + 1}: ${e instanceof Error ? e.message : 'check the values.'}`,
          );
        }
        if (row.original) {
          changed.push({ data, account, previous: row.original });
          return;
        }
        const group = created.get(account.id) || { account, entries: [] };
        group.entries.push(data);
        // Paying for someone else with this person's money starts an IOU.
        const iou =
          data.paidFor !== undefined
            ? iouFor(data, row.person.trim(), addDays(row.date, 14), (p) => p || me || 'You')
            : null;
        if (iou) group.entries.push(iou);
        created.set(account.id, group);
      });
      for (const { account, entries } of created.values()) {
        if (v.saveBatch) await v.saveBatch(entries, account);
        else for (const entry of entries) await v.saveTransaction(entry, account);
      }
      for (const { data, account, previous } of changed)
        await v.saveTransaction(data, account, previous);
      const count = filled.length;
      toast.success(
        editing
          ? `${count} ${count === 1 ? 'entry' : 'entries'} updated`
          : `${count} ${count === 1 ? 'entry' : 'entries'} saved`,
      );
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save.');
    } finally {
      setBusy(false);
    }
  }
  const personOptions = (current: string) => [
    ...others,
    ...(current && !others.some((p) => p.toLowerCase() === current.toLowerCase()) ? [current] : []),
  ];
  const label = (p: string) => (p ? p : me ? `${me} (you)` : 'You');
  const title = editing
    ? rows.length === 1
      ? 'Edit entry'
      : `Edit ${rows.length} entries`
    : 'New entries';
  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={title}
      description={
        editing
          ? undefined
          : isMacOS
            ? 'Return adds a row. ⌘+Return saves.'
            : 'Enter adds a row. Ctrl+Enter saves.'
      }
      wide
      confirmDiscard={dirty}
    >
      <AccountForm open={creating} onOpenChange={setCreating} />
      <form
        className="entries-dialog"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {!accounts.length && (
          <div className="entries-empty">
            <strong>Add an account first</strong>
            <p className="muted">
              Entries belong to an account, such as your bank, a wallet or cash. Create one and
              you&apos;ll come straight back here.
            </p>
            <Button type="button" onClick={() => setCreating(true)}>
              <Plus size={16} /> Create account
            </Button>
          </div>
        )}
        <div className="entries-sheet" ref={sheet} hidden={!accounts.length}>
          {rows.map((row, index) => {
            const account = accountOf(row.accountId || fallbackId),
              n = index + 1,
              forOther =
                row.type === 'debit' &&
                !row.pending &&
                row.paidFor.toLowerCase() !== row.person.toLowerCase();
            return (
              <div
                key={row.key}
                className={`entry-row ${row.type === 'credit' ? 'is-credit' : 'is-debit'} ${personRow(row.person).className || ''}`}
                style={personRow(row.person).style}
                role="group"
                aria-label={`Entry ${n}`}
              >
                <span className="entry-n" aria-hidden="true">
                  {n}
                </span>
                <div className="entry-main">
                  <div className="entry-type" role="group" aria-label={`Type for entry ${n}`}>
                    <button
                      type="button"
                      aria-pressed={row.type === 'credit'}
                      className={row.type === 'credit' ? 'on credit' : undefined}
                      onClick={() => update(row.key, { type: 'credit' })}
                    >
                      Credit
                    </button>
                    <button
                      type="button"
                      aria-pressed={row.type === 'debit'}
                      className={row.type === 'debit' ? 'on debit' : undefined}
                      onClick={() => update(row.key, { type: 'debit' })}
                    >
                      Debit
                    </button>
                  </div>
                  <div className="entry-amount" onKeyDown={(e) => onEnter(e, index)}>
                    <AmountInput
                      name={`amount-${n}`}
                      aria-label={`Amount for entry ${n}`}
                      value={row.amount}
                      onBlur={() => {}}
                      onChange={(amount) => update(row.key, { amount })}
                      currency={account?.currency || 'USD'}
                    />
                  </div>
                  <input
                    className="input entry-description"
                    aria-label={`Description for entry ${n}`}
                    placeholder={row.type === 'credit' ? 'e.g. Salary' : 'e.g. Groceries'}
                    maxLength={240}
                    value={row.description}
                    onChange={(e) => update(row.key, { description: e.target.value })}
                    onKeyDown={(e) => onEnter(e, index)}
                  />
                  <input
                    className="input entry-date"
                    type="date"
                    aria-label={`${row.pending ? 'Due date' : 'Date'} for entry ${n}`}
                    value={row.date}
                    onChange={(e) => update(row.key, { date: e.target.value })}
                    onKeyDown={(e) => onEnter(e, index)}
                  />
                </div>
                <div className="entry-more">
                  <label className="entry-field">
                    <span>Account</span>
                    <Select
                      aria-label={`Account for entry ${n}`}
                      value={row.accountId || fallbackId}
                      disabled={Boolean(row.original)}
                      onChange={(e) => update(row.key, { accountId: e.target.value })}
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} · {a.currency}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="entry-field">
                    <span>Whose money</span>
                    <Select
                      aria-label={`Whose money for entry ${n}`}
                      value={toOption(row.person)}
                      onChange={(e) => update(row.key, { person: fromOption(e.target.value) })}
                    >
                      <option value={ME}>{label('')}</option>
                      {personOptions(row.person).map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </Select>
                  </label>
                  {row.type === 'debit' && !row.pending && (
                    <label className="entry-field">
                      <span>Who was it for</span>
                      <Select
                        aria-label={`Who entry ${n} was for`}
                        value={toOption(row.paidFor)}
                        onChange={(e) => update(row.key, { paidFor: fromOption(e.target.value) })}
                      >
                        <option value={ME}>{label('')}</option>
                        {personOptions(row.paidFor).map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </Select>
                    </label>
                  )}
                  <label className="entry-check">
                    <Checkbox
                      aria-label={`Still to come for entry ${n}`}
                      checked={row.pending}
                      disabled={Boolean(row.original?.owedBy)}
                      onChange={(e) => update(row.key, { pending: e.target.checked })}
                    />
                    <span>Still to come</span>
                  </label>
                  <div className="entry-actions">
                    <button
                      type="button"
                      className={`ov-quick visible entry-more-toggle${row.reference || row.notes ? ' has-notes' : ''}`}
                      aria-label={`${row.more ? 'Hide' : 'Add'} reference and notes for entry ${n}`}
                      aria-expanded={row.more}
                      title="Reference and notes"
                      onClick={() => update(row.key, { more: !row.more })}
                    >
                      <NotebookPen size={14} />
                    </button>
                    {!editing && (
                      <button
                        type="button"
                        className="ov-quick visible"
                        aria-label={`Duplicate entry ${n}`}
                        title="Duplicate"
                        disabled={rows.length >= MAX_ROWS}
                        onClick={() => {
                          setDirty(true);
                          setRows((all) => [
                            ...all.slice(0, index + 1),
                            { ...row, key: crypto.randomUUID(), original: undefined },
                            ...all.slice(index + 1),
                          ]);
                        }}
                      >
                        <Copy size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="ov-quick visible"
                      aria-label={`Remove entry ${n}`}
                      title={editing ? 'Leave out of this edit' : 'Remove'}
                      disabled={rows.length === 1}
                      onClick={() => {
                        setDirty(true);
                        setRows((all) => all.filter((r) => r.key !== row.key));
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                {row.more && (
                  <div className="entry-extra">
                    <input
                      className="input"
                      aria-label={`Reference for entry ${n}`}
                      placeholder="Reference (optional), e.g. invoice number"
                      maxLength={120}
                      value={row.reference}
                      onChange={(e) => update(row.key, { reference: e.target.value })}
                      onKeyDown={(e) => onEnter(e, index)}
                    />
                    <textarea
                      className="input textarea"
                      aria-label={`Notes for entry ${n}`}
                      placeholder="Notes (optional)"
                      maxLength={3000}
                      rows={2}
                      value={row.notes}
                      onChange={(e) => update(row.key, { notes: e.target.value })}
                    />
                  </div>
                )}
                {forOther && !row.original && (
                  <p className="entry-note">
                    {label(row.paidFor)} will owe {row.person ? row.person : 'you'} this. It goes to
                    Coming up until it&apos;s paid back.
                  </p>
                )}
              </div>
            );
          })}
        </div>
        {!editing && accounts.length > 0 && (
          <div className="entries-tools">
            <Button
              type="button"
              variant="secondary"
              size="small"
              disabled={rows.length >= MAX_ROWS}
              onClick={() => addRow(rows.at(-1))}
            >
              <Plus size={15} /> Add row
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="small"
              aria-expanded={pasting}
              onClick={() => setPasting(!pasting)}
            >
              <ClipboardPaste size={15} /> Paste rows
            </Button>
          </div>
        )}
        {!editing && pasting && (
          <div className="entries-paste">
            <label className="field">
              <span className="field-label">Paste from a spreadsheet</span>
              <Textarea
                aria-label="Paste from a spreadsheet"
                rows={3}
                value={paste}
                onChange={(e) => setPaste(e.target.value)}
                placeholder={'2026-12-01\tcredit\t100.00\tSalary'}
              />
              <span className="hint">
                Columns: date, credit or debit (received/paid work too), amount, description, and
                optionally whose money it is, a reference and notes. No header row.
              </span>
            </label>
            <Button
              type="button"
              variant="secondary"
              size="small"
              disabled={!paste.trim()}
              onClick={() => {
                try {
                  const last = rows.at(-1),
                    added = pasteRows(paste).map((p): Row => ({
                      ...blank({ accountId: last?.accountId }),
                      type: p.type,
                      amount: p.amount,
                      date: p.date,
                      description: p.description,
                      ...(p.person !== undefined ? { person: p.person, paidFor: p.person } : {}),
                      reference: p.reference || '',
                      notes: p.notes || '',
                      more: Boolean(p.reference || p.notes),
                    })),
                    kept = rows.filter((r) => !isBlank(r));
                  if (kept.length + added.length > MAX_ROWS)
                    throw new Error(`Use up to ${MAX_ROWS} entries.`);
                  setRows([...kept, ...added]);
                  setDirty(true);
                  setPaste('');
                  setError('');
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Check the pasted rows.');
                }
              }}
            >
              Add pasted rows
            </Button>
          </div>
        )}
        {error && (
          <p className="error entries-error" role="alert">
            {error}
          </p>
        )}
        <footer className="modal-footer">
          {dirty ? (
            <DiscardButton onDiscard={onClose} />
          ) : (
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
          )}
          <Button disabled={busy || !filled.length}>
            {busy ? <Spinner /> : <Save size={16} />}
            {editing
              ? `Save ${filled.length === 1 ? 'changes' : `${filled.length} entries`}`
              : `Save ${filled.length || ''} ${filled.length === 1 ? 'entry' : 'entries'}`.replace(
                  '  ',
                  ' ',
                )}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
