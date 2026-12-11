'use client';
import { savedMessage } from '@/lib/desktop/native';
import { useState } from 'react';
import { useForm, Controller, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from '@/lib/validation';
import { toast } from 'sonner';
import { Save, Plus } from 'lucide-react';
import { isoDate, type Transaction, type TransactionData } from '@/lib/ledger/model';
import { iouFor } from '@/lib/ledger/iou';
import { parseMoney, decimalMoney } from '@/lib/ledger/calculate';
import { addDays, today } from '@/lib/utils';
import { useVault } from '@/components/vault/context';
import {
  Checkbox,
  Modal,
  Field,
  Input,
  Select,
  Textarea,
  Spinner,
  DiscardButton,
} from '../ui/controls';
import { Button } from '../ui/button';
import { AmountInput } from '../ui/amount-input';
import { entryPerson, fromOption, ME, people, personOf, toOption } from '@/lib/ledger/people';
const schema = z.object({
  accountId: z.string().uuid(),
  type: z.enum(['credit', 'debit']),
  timing: z.enum(['done', 'pending']),
  amount: z.string().min(1),
  description: z.string().trim().min(1, 'Add a description.').max(240),
  date: isoDate,
  reference: z.string().max(120),
  notes: z.string().max(3000),
  person: z.string().trim().max(60),
  paidFor: z.string().trim().max(60),
  payback: z.boolean(),
  expected: z.string(),
});
const NEW = '__new_person__';
type Values = z.infer<typeof schema>;
export function TransactionForm({
  open,
  onOpenChange,
  accountId,
  transaction,
  defaultType = 'credit',
  defaultPending = false,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  accountId?: string;
  transaction?: Transaction;
  defaultType?: 'credit' | 'debit';
  defaultPending?: boolean;
}) {
  return (
    <Modal
      confirmDiscard
      open={open}
      onOpenChange={onOpenChange}
      title={transaction ? 'Edit transaction' : 'Add transaction'}
    >
      <TransactionFields
        key={`${transaction?.id || accountId || 'new'}-${defaultType}-${defaultPending}`}
        accountId={accountId}
        transaction={transaction}
        defaultType={defaultType}
        defaultPending={defaultPending}
        onDone={() => onOpenChange(false)}
      />
    </Modal>
  );
}
function TransactionFields({
  accountId,
  transaction,
  defaultType,
  defaultPending,
  onDone,
}: {
  accountId?: string;
  transaction?: Transaction;
  defaultType: 'credit' | 'debit';
  defaultPending: boolean;
  onDone: () => void;
}) {
  const v = useVault(),
    [busy, setBusy] = useState(false);
  const accounts = v.accounts.filter((a) => !a.archived),
    initial = v.accounts.find((a) => a.id === (transaction?.accountId || accountId));
  const f = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      accountId: initial?.id || accounts[0]?.id || '',
      type: transaction ? (transaction.type === 'debit' ? 'debit' : 'credit') : defaultType,
      timing: (transaction ? transaction.status === 'pending' : defaultPending)
        ? 'pending'
        : 'done',
      amount: transaction ? decimalMoney(transaction.amount, initial!.currency) : '',
      description: transaction?.description || '',
      date: transaction?.date || today(),
      reference: transaction?.reference || '',
      notes: transaction?.notes || '',
      person: transaction ? entryPerson(transaction, initial) : initial ? personOf(initial) : '',
      paidFor:
        transaction?.paidFor ??
        (transaction ? entryPerson(transaction, initial) : initial ? personOf(initial) : ''),
      payback: true,
      expected: '',
    },
  });
  const [newPerson, setNewPerson] = useState(false);
  const selectedId = useWatch({ control: f.control, name: 'accountId' }),
    type = useWatch({ control: f.control, name: 'type' }),
    pending = useWatch({ control: f.control, name: 'timing' }) === 'pending';
  const selected = v.accounts.find((a) => a.id === selectedId),
    others = people(v.accounts, v.transactions),
    me = v.preferences?.name.trim().split(/\s+/)[0],
    personName = (p: string) => p || me || 'You',
    paidForValue = useWatch({ control: f.control, name: 'paidFor' }),
    whose = useWatch({ control: f.control, name: 'person' }),
    payback = useWatch({ control: f.control, name: 'payback' }),
    showPaidFor = type === 'debit' && !pending && !transaction?.move,
    forOther = showPaidFor && paidForValue.trim().toLowerCase() !== whose.trim().toLowerCase();
  async function submit(values: Values, again = false) {
    setBusy(true);
    try {
      const account = v.accounts.find((a) => a.id === values.accountId);
      if (!account) throw new Error('Choose an account.');
      const person = values.person.trim(),
        own = person.toLowerCase() === personOf(account).toLowerCase();
      const now = new Date().toISOString();
      const paying = values.type === 'debit' && values.timing === 'done',
        paidFor = values.paidFor.trim(),
        forOther = paying && paidFor.toLowerCase() !== person.toLowerCase();
      const entry: TransactionData = {
        type: values.type,
        ...(values.timing === 'pending' ? { status: 'pending' as const } : {}),
        // Only store a person when it differs from the account's, so the account default applies.
        ...(own ? {} : { person }),
        ...(transaction?.move ? { move: true as const } : {}),
        ...(forOther ? { paidFor } : {}),
        ...(transaction?.owedBy !== undefined ? { owedBy: transaction.owedBy } : {}),
        amount: parseMoney(values.amount, account.currency),
        description: values.description,
        date: values.date,
        reference: values.reference,
        notes: values.notes,
        createdAt: transaction?.createdAt || now,
        updatedAt: now,
      };
      await v.saveTransaction(entry, account, transaction);
      // A payment for someone else, made with this person's money, starts an IOU.
      const iou =
        !transaction && forOther && values.payback
          ? iouFor(entry, person, values.expected || addDays(values.date, 14), personName, now)
          : null;
      if (iou) await v.saveTransaction(iou, account);
      toast.success(
        savedMessage(
          iou
            ? `Saved, and added "${iou.description.split(' · ')[0]}" to Coming up`
            : transaction
              ? 'Transaction updated'
              : 'Transaction added',
        ),
      );
      if (again) {
        f.reset({ ...values, amount: '', description: '', reference: '', notes: '' });
        setTimeout(() => f.setFocus('amount'), 0);
      } else onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to save transaction.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={f.handleSubmit((values) => submit(values))}>
      <div className="modal-body form-grid">
        <div className="span-2">
          <Field label="Account" error={f.formState.errors.accountId?.message}>
            <Controller
              control={f.control}
              name="accountId"
              render={({ field }) => (
                <Select
                  {...field}
                  disabled={Boolean(transaction)}
                  onChange={(e) => {
                    field.onChange(e);
                    const next = v.accounts.find((a) => a.id === e.target.value);
                    if (next) {
                      f.setValue('person', personOf(next));
                      f.setValue('paidFor', personOf(next));
                    }
                  }}
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.person ? `${a.person}: ` : ''}
                      {a.name} · {a.currency}
                    </option>
                  ))}
                </Select>
              )}
            />
          </Field>
        </div>
        <div className="span-2">
          <Field
            label="Whose money is it?"
            hint={
              others.length
                ? undefined
                : 'Keeping money for someone else in this account? Add their name.'
            }
          >
            {newPerson ? (
              <div className="inline-field">
                <Input
                  {...f.register('person')}
                  aria-label="Person's name"
                  placeholder="e.g. Sara"
                  maxLength={60}
                  autoFocus
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setNewPerson(false);
                    f.setValue('person', selected ? personOf(selected) : '');
                  }}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <Controller
                control={f.control}
                name="person"
                render={({ field }) => (
                  <Select
                    {...field}
                    value={toOption(
                      others.find((p) => p.toLowerCase() === field.value.toLowerCase()) ??
                        field.value,
                    )}
                    onChange={(e) => {
                      if (e.target.value === NEW) {
                        setNewPerson(true);
                        f.setValue('person', '');
                      } else {
                        const next = fromOption(e.target.value);
                        if (f.getValues('paidFor') === f.getValues('person'))
                          f.setValue('paidFor', next);
                        field.onChange(next);
                      }
                    }}
                  >
                    <option value={ME}>{me ? `${me} (you)` : 'You'}</option>
                    {others.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                    <option value={NEW}>Someone else…</option>
                  </Select>
                )}
              />
            )}
          </Field>
        </div>
        <Field label="Transaction type">
          <Controller
            control={f.control}
            name="type"
            render={({ field }) => (
              <Select {...field}>
                <option value="credit">Received</option>
                <option value="debit">Paid</option>
              </Select>
            )}
          />
        </Field>
        <Field label="Has it happened?">
          <Controller
            control={f.control}
            name="timing"
            render={({ field }) => (
              <Select {...field}>
                <option value="done">Yes, it&apos;s done</option>
                <option value="pending">
                  {type === 'debit' ? 'Not yet, still to pay' : 'Not yet, still to receive'}
                </option>
              </Select>
            )}
          />
        </Field>
        <Field label="Amount" error={f.formState.errors.amount?.message}>
          <Controller
            control={f.control}
            name="amount"
            render={({ field }) => (
              <AmountInput {...field} currency={selected?.currency || 'USD'} />
            )}
          />
        </Field>
        <Field
          label={pending ? 'Due date' : 'Transaction date'}
          error={f.formState.errors.date?.message}
        >
          <Input type="date" {...f.register('date')} />
        </Field>
        {showPaidFor && (
          <div className="span-2 paid-for">
            <Field label="Who was it for?">
              <Controller
                control={f.control}
                name="paidFor"
                render={({ field }) => (
                  <Select
                    {...field}
                    onChange={(e) => field.onChange(fromOption(e.target.value))}
                    value={toOption(
                      others.find((p) => p.toLowerCase() === field.value.toLowerCase()) ??
                        field.value,
                    )}
                  >
                    <option value={ME}>{me ? `${me} (you)` : 'You'}</option>
                    {[
                      ...new Set([...others, ...(whose && !others.includes(whose) ? [whose] : [])]),
                    ].map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </Select>
                )}
              />
            </Field>
            {forOther && !transaction && (
              <div className="payback">
                <label className="checkbox-label">
                  <Controller
                    control={f.control}
                    name="payback"
                    render={({ field }) => (
                      <Checkbox
                        checked={field.value}
                        onChange={(e) => field.onChange(e.target.checked)}
                      />
                    )}
                  />
                  <span>
                    {paidForValue
                      ? `${paidForValue} will pay ${whose ? whose : 'me'} back`
                      : `I'll pay ${whose} back`}
                  </span>
                </label>
                {payback && (
                  <Field label="Expected by (optional)">
                    <Input type="date" {...f.register('expected')} />
                  </Field>
                )}
              </div>
            )}
          </div>
        )}
        <div className="span-2">
          <Field label="Description" error={f.formState.errors.description?.message}>
            <Input
              {...f.register('description')}
              maxLength={240}
              placeholder="What was this transaction for?"
            />
          </Field>
        </div>
        <div className="span-2">
          <Field label="Reference (optional)">
            <Input {...f.register('reference')} maxLength={120} />
          </Field>
        </div>
        <div className="span-2">
          <Field label="Notes (optional)">
            <Textarea {...f.register('notes')} rows={3} maxLength={3000} />
          </Field>
        </div>
      </div>
      <footer className="modal-footer">
        <DiscardButton onDiscard={onDone} disabled={busy} />
        {!transaction && (
          <Button
            type="button"
            variant="info"
            disabled={busy || v.working || !accounts.length}
            onClick={f.handleSubmit((values) => submit(values, true))}
          >
            <Plus size={16} />
            Save and add another
          </Button>
        )}
        <Button type="submit" disabled={busy || v.working || !accounts.length}>
          {busy ? <Spinner /> : <Save size={16} />} Save transaction
        </Button>
      </footer>
    </form>
  );
}
