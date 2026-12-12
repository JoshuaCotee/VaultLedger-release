'use client';
import { useState } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { toast } from 'sonner';
import { useVault } from '@/components/vault/context';
import type { Account, Transaction } from '@/lib/ledger/model';
import { displayMoney, parseMoney } from '@/lib/ledger/calculate';
import { fromOption, moveEntries, people, shares, toOption } from '@/lib/ledger/people';
import { today } from '@/lib/utils';
import { Button } from '../ui/button';
import { Field, Input, Modal, Select, Spinner } from '../ui/controls';
import { AmountInput } from '../ui/amount-input';
/** Whose money sits in one account, with a way to move it between people. */
export function AccountShares({
  account,
  transactions,
}: {
  account: Account;
  transactions: Transaction[];
}) {
  const v = useVault(),
    [moving, setMoving] = useState(false);
  const rows = shares(account, transactions),
    me = v.preferences?.name.trim().split(/\s+/)[0];
  const label = (person: string) => (person ? person : me ? `${me} (you)` : 'You');
  if (rows.length < 2 && !people(v.accounts, v.transactions).length) return null;
  return (
    <section className="card shares-card" aria-labelledby="shares-heading">
      <header className="card-header">
        <div>
          <h2 id="shares-heading">Whose money is in here</h2>
          <p className="muted">Each person&apos;s part of this balance.</p>
        </div>
        <Button
          variant="secondary"
          size="small"
          disabled={account.archived || v.working}
          onClick={() => setMoving(true)}
        >
          <ArrowRightLeft size={15} /> Move between people
        </Button>
      </header>
      <ul className="shares-list">
        {rows.map((r) => (
          <li key={r.person || '*'}>
            <span className="avatar" aria-hidden="true">
              {(r.person || me || 'Y').slice(0, 2).toUpperCase()}
            </span>
            <strong>{label(r.person)}</strong>
            <span className={`money${r.amount < 0n ? ' debit-text' : ''}`}>
              {displayMoney(r.amount, account.currency)}
            </span>
          </li>
        ))}
      </ul>
      <MoveForm
        open={moving}
        onOpenChange={setMoving}
        account={account}
        options={[
          ['', label('')],
          ...people(v.accounts, v.transactions).map((p): [string, string] => [p, p]),
        ]}
      />
    </section>
  );
}
function MoveForm({
  open,
  onOpenChange,
  account,
  options,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: Account;
  options: [string, string][];
}) {
  const v = useVault(),
    [from, setFrom] = useState(''),
    [to, setTo] = useState(options[1]?.[0] ?? ''),
    [amount, setAmount] = useState(''),
    [date, setDate] = useState(today()),
    [note, setNote] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (from.toLowerCase() === to.toLowerCase()) throw new Error('Choose two different people.');
      if (!v.saveBatch) throw new Error('Moving money is not available here.');
      const name = (p: string) => options.find(([value]) => value === p)?.[1] || p;
      await v.saveBatch(
        moveEntries({
          from,
          to,
          amount: parseMoney(amount, account.currency),
          date,
          note: note.trim(),
          fromName: name(from),
          toName: name(to),
        }),
        account,
      );
      toast.success('Money moved');
      setAmount('');
      setNote('');
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to move money.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Move between people">
      <form onSubmit={save}>
        <div className="modal-body form-grid">
          <p className="hint span-2">
            The account balance stays the same. Only whose money it is changes.
          </p>
          <Field label="From">
            <Select value={toOption(from)} onChange={(e) => setFrom(fromOption(e.target.value))}>
              {options.map(([value, text]) => (
                <option key={value || '*'} value={toOption(value)}>
                  {text}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="To">
            <Select value={toOption(to)} onChange={(e) => setTo(fromOption(e.target.value))}>
              {options.map(([value, text]) => (
                <option key={value || '*'} value={toOption(value)}>
                  {text}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Amount">
            <AmountInput
              name="amount"
              value={amount}
              onChange={setAmount}
              onBlur={() => {}}
              currency={account.currency}
            />
          </Field>
          <Field label="Date">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <div className="span-2">
            <Field label="Note (optional)">
              <Input
                value={note}
                maxLength={120}
                placeholder="e.g. Her share of the rent"
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
          </div>
          {error && (
            <p className="error span-2" role="alert">
              {error}
            </p>
          )}
        </div>
        <footer className="modal-footer">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={busy || !amount}>
            {busy ? <Spinner /> : <ArrowRightLeft size={16} />} Move money
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
