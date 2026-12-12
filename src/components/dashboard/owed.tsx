'use client';
import { useState } from 'react';
import { HandCoins } from 'lucide-react';
import { toast } from 'sonner';
import { useVault } from '@/components/vault/context';
import type { Transaction } from '@/lib/ledger/model';
import { decimalMoney, displayMoney, parseMoney } from '@/lib/ledger/calculate';
import { applyRepayment, balancesWithOwner, isIou } from '@/lib/ledger/iou';
import { entryPerson } from '@/lib/ledger/people';
import { useSettle } from '../transactions/use-settle';
import { Button } from '../ui/button';
import { Field, Modal, Spinner } from '../ui/controls';
import { AmountInput } from '../ui/amount-input';
const DAY = 86_400_000;
function age(date: string, now: string) {
  const days = Math.round((Date.parse(now) - Date.parse(date)) / DAY);
  return days <= 0 ? 'today' : days === 1 ? '1 day' : `${days} days`;
}
/** Who owes whom between the vault owner and the people they keep money for. */
export function OwedCard({ currency, now }: { currency: string; now: string }) {
  const v = useVault(),
    [settling, setSettling] = useState<{ person: string; items: Transaction[] } | null>(null);
  const inCurrency = v.transactions.filter(
    (t) => v.accounts.find((a) => a.id === t.accountId)?.currency === currency,
  );
  const rows = balancesWithOwner(inCurrency, v.accounts);
  if (!rows.length) return null;
  const itemsFor = (person: string) =>
    inCurrency.filter((t) => {
      if (!isIou(t)) return false;
      const payer = entryPerson(
        t,
        v.accounts.find((a) => a.id === t.accountId),
      );
      const p = person.toLowerCase();
      return (!payer && t.owedBy!.toLowerCase() === p) || (payer.toLowerCase() === p && !t.owedBy);
    });
  return (
    <section className="card ov-stack ov-owed" aria-label="Owed between people">
      {rows.map((r, i) => (
        <div key={r.person}>
          {i > 0 && <div className="ov-rule" />}
          <div className="ov-figure">
            <span className="ov-key">
              <i className={`ov-ring ${r.net > 0n ? 'in' : 'out'}`} />
              {r.net > 0n ? `${r.person} owes you` : `You owe ${r.person}`}
            </span>
            <strong>{displayMoney(r.net > 0n ? r.net : -r.net, currency)}</strong>
            <span className="ov-note">
              {r.items} {r.items === 1 ? 'item' : 'items'} · oldest {age(r.oldest, now)}
            </span>
          </div>
          <Button
            variant="secondary"
            size="small"
            className="ov-settle"
            disabled={v.working}
            onClick={() => setSettling({ person: r.person, items: itemsFor(r.person) })}
          >
            <HandCoins size={15} /> Settle up
          </Button>
        </div>
      ))}
      <SettleDialog
        title={settling ? `Settle up with ${settling.person}` : ''}
        items={settling?.items || []}
        currency={currency}
        onClose={() => setSettling(null)}
      />
    </section>
  );
}
/**
 * Records money paid back. The amount is applied to the oldest items first;
 * a smaller amount leaves the rest open.
 */
export function SettleDialog({
  title,
  items,
  currency,
  onClose,
}: {
  title: string;
  items: Transaction[];
  currency: string;
  onClose: () => void;
}) {
  const settle = useSettle(),
    total = items.reduce((sum, t) => sum + BigInt(t.amount), 0n),
    [amount, setAmount] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const open = items.length > 0;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const value = BigInt(parseMoney(amount || decimalMoney(total, currency), currency));
      if (value > total) throw new Error('That is more than what is still open.');
      const { parts } = applyRepayment(items, value);
      for (const { entry, paid } of parts) await settle(entry, paid, true);
      toast.success(value < total ? 'Part settled, the rest is still open' : 'All settled');
      setAmount('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to settle.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setAmount('');
          setError('');
          onClose();
        }
      }}
      title={title}
    >
      <form onSubmit={save}>
        <div className="modal-body form-grid">
          <p className="hint span-2">
            Still open: <strong>{displayMoney(total, currency)}</strong>
            {items.length > 1 ? ` across ${items.length} items, oldest first.` : '.'} Enter less to
            settle part of it.
          </p>
          <div className="span-2">
            <Field label="Amount paid back">
              <AmountInput
                name="amount"
                value={amount}
                onChange={setAmount}
                onBlur={() => {}}
                currency={currency}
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
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy}>
            {busy ? <Spinner /> : <HandCoins size={16} />}{' '}
            {amount ? 'Settle this amount' : 'Settle all'}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
