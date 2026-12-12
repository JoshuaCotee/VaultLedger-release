'use client';
import { useState } from 'react';
import { useForm, useWatch, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from '@/lib/validation';
import { toast } from 'sonner';
import { Plus, Save, Trash2 } from 'lucide-react';
import { accountSchema, emptyBank, type Account } from '@/lib/ledger/model';
import { people } from '@/lib/ledger/people';
import { emptyProvider, type ProviderType } from '@/lib/ledger/providers';
import { ProviderPicker } from './provider-mark';
import { ProviderControls, WalletDetails } from './provider-fields';
import { CurrencySelect } from '../ui/currency-select';
import { AmountInput } from '../ui/amount-input';
import { parseMoney, decimalMoney } from '@/lib/ledger/calculate';
import { useVault } from '../vault/context';
import { Modal, Field, Input, Select, Textarea, Spinner, DiscardButton } from '../ui/controls';
import { Button } from '../ui/button';
type SplitRow = { id: string; person: string; amount: string };
/** Checks the split rows and turns them into stored parts of the opening balance. */
function parseSplit(rows: SplitRow[], currency: string, opening: string, owner: string) {
  const parts = rows
    .filter((r) => r.person.trim() || r.amount.trim())
    .map((r, i) => {
      const person = r.person.trim();
      if (!person) throw new Error(`Add a name for person ${i + 1} in the split.`);
      if (person.toLowerCase() === owner.toLowerCase())
        throw new Error(`${person} already has the rest of the balance. Remove that row.`);
      return { person, amount: parseMoney(r.amount, currency) };
    });
  const total = parts.reduce((sum, p) => sum + BigInt(p.amount), 0n);
  if (total > BigInt(opening))
    throw new Error('The split adds up to more than the opening balance.');
  return parts;
}
const schema = accountSchema
  .omit({ openingBalance: true, openingSplit: true, archived: true, provider: true })
  .extend({ opening: z.string().min(1) });
type Values = z.infer<typeof schema>;
export function AccountForm({
  open,
  onOpenChange,
  account,
}: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
  account?: Account;
}) {
  return (
    <Modal
      confirmDiscard
      open={open}
      onOpenChange={onOpenChange}
      title={account ? 'Edit account' : 'New account'}
      wide
    >
      <AccountSetup account={account} onDone={() => onOpenChange(false)} />
    </Modal>
  );
}
function AccountSetup({ account, onDone }: { account?: Account; onDone: () => void }) {
  const [type, setType] = useState<ProviderType | null>(
    account?.provider?.type || (account ? 'bank' : null),
  );
  if (!type)
    return (
      <div className="modal-body">
        <p className="picker-heading">Choose an account type</p>
        <ProviderPicker onSelect={setType} />
      </div>
    );
  return <AccountFields account={account} type={type} onDone={onDone} />;
}
function AccountFields({
  account,
  type,
  onDone,
}: {
  account?: Account;
  type: ProviderType;
  onDone: () => void;
}) {
  const vault = useVault(),
    [tab, setTab] = useState('profile'),
    [busy, setBusy] = useState(false),
    [provider, setProvider] = useState(account?.provider || emptyProvider(type)),
    [split, setSplit] = useState<SplitRow[]>(
      (account?.openingSplit || []).map((part) => ({
        id: crypto.randomUUID(),
        person: part.person,
        amount: decimalMoney(part.amount, account!.currency),
      })),
    );
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: account?.name || '',
      person: account?.person || '',
      currency: account?.currency || vault.preferences?.currency || 'USD',
      opening: account ? decimalMoney(account.openingBalance, account.currency) : '0',
      color: account?.color || 'slate',
      icon: account?.icon || 'bank',
      bank: account?.bank || { ...emptyBank },
    },
  });
  const currency = useWatch({ control: form.control, name: 'currency' }),
    whose = useWatch({ control: form.control, name: 'person' }) || '',
    hasTransactions = !!account && vault.transactions.some((t) => t.accountId === account.id);
  async function submit(values: Values) {
    setBusy(true);
    try {
      const { opening, person, ...data } = values;
      const openingBalance = parseMoney(opening, currency, true),
        openingSplit = parseSplit(split, currency, openingBalance, person?.trim() || '');
      await vault.saveAccount(
        {
          ...data,
          ...(person?.trim() ? { person: person.trim() } : {}),
          provider,
          openingBalance,
          ...(openingSplit.length ? { openingSplit } : {}),
          archived: account?.archived || false,
        },
        account,
      );
      toast.success('Account saved');
      onDone();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to save.');
    } finally {
      setBusy(false);
    }
  }
  const bankFields = [
    ['name', 'Bank name'],
    ['holder', 'Account holder'],
    ['title', 'Account title'],
    ['number', 'Account number'],
    ['iban', 'IBAN'],
    ['branch', 'Branch'],
    ['code', 'Routing / SWIFT code'],
    ['type', 'Account type'],
  ] as const;
  return (
    <form
      onSubmit={form.handleSubmit(submit, () => {
        setTab('profile');
        toast.error('Check the required fields.');
      })}
    >
      <div className="modal-tabs">
        <button
          type="button"
          className={tab === 'profile' ? 'active' : ''}
          onClick={() => setTab('profile')}
        >
          Account
        </button>
        <button
          type="button"
          className={tab === 'details' ? 'active' : ''}
          onClick={() => setTab('details')}
        >
          Details
        </button>
      </div>
      <div className="modal-body">
        <div className="form-grid" hidden={tab !== 'profile'}>
          <Field label="Account name" error={form.formState.errors.name?.message}>
            <Input {...form.register('name')} placeholder="e.g. Everyday savings" maxLength={100} />
          </Field>
          <Field
            label="Whose money is this?"
            hint="Leave blank if it's yours. Add a name to keep someone else's money apart."
          >
            <Input
              {...form.register('person')}
              placeholder={vault.preferences?.name.trim() || 'Me'}
              maxLength={60}
              list="vault-people"
              autoComplete="off"
            />
            <datalist id="vault-people">
              {people(vault.accounts).map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </Field>
          <Field label="Currency">
            <Controller
              control={form.control}
              name="currency"
              render={({ field }) => (
                <CurrencySelect
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={hasTransactions}
                />
              )}
            />
          </Field>
          <ProviderControls value={provider} onChange={setProvider} />
          <Field
            label={`Opening balance (${currency})`}
            error={form.formState.errors.opening?.message}
            hint={hasTransactions ? 'Use reconciliation to change the balance.' : undefined}
          >
            <Controller
              control={form.control}
              name="opening"
              render={({ field }) => (
                <AmountInput
                  {...field}
                  currency={currency}
                  disabled={hasTransactions}
                  allowNegative
                />
              )}
            />
          </Field>
          <div className="span-2 opening-split">
            <div className="opening-split-head">
              <div>
                <strong>Split the starting balance</strong>
                <span className="hint">
                  Is some of this money someone else&apos;s? Add their part. The rest stays{' '}
                  {whose.trim() ? `${whose.trim()}'s` : 'yours'}.
                </span>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="small"
                disabled={split.length >= 20}
                onClick={() =>
                  setSplit((rows) => [...rows, { id: crypto.randomUUID(), person: '', amount: '' }])
                }
              >
                <Plus size={15} /> Add a person
              </Button>
            </div>
            {split.map((row, i) => (
              <div className="opening-split-row" key={row.id}>
                <Input
                  aria-label={`Person ${i + 1}`}
                  placeholder="Name, e.g. Sara"
                  value={row.person}
                  maxLength={60}
                  list="vault-people"
                  onChange={(e) =>
                    setSplit((rows) =>
                      rows.map((r) => (r.id === row.id ? { ...r, person: e.target.value } : r)),
                    )
                  }
                />
                <AmountInput
                  name={`split-${i}`}
                  value={row.amount}
                  onBlur={() => {}}
                  currency={currency}
                  onChange={(amount) =>
                    setSplit((rows) => rows.map((r) => (r.id === row.id ? { ...r, amount } : r)))
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove person ${i + 1}`}
                  onClick={() => setSplit((rows) => rows.filter((r) => r.id !== row.id))}
                >
                  <Trash2 size={15} />
                </Button>
              </div>
            ))}
          </div>
          <Field label="Color">
            <Controller
              control={form.control}
              name="color"
              render={({ field }) => (
                <Select {...field}>
                  {['slate', 'blue', 'emerald', 'violet', 'amber'].map((c) => (
                    <option key={c} value={c}>
                      {c[0].toUpperCase() + c.slice(1)}
                    </option>
                  ))}
                </Select>
              )}
            />
          </Field>
        </div>
        <div hidden={tab !== 'details'}>
          {provider.type === 'bank' ? (
            <div className="form-grid">
              {bankFields.map(([name, label]) => (
                <Field key={name} label={label}>
                  <Input
                    {...form.register(`bank.${name}`)}
                    maxLength={name === 'number' || name === 'iban' ? 100 : 120}
                    autoComplete="off"
                  />
                </Field>
              ))}
              <div className="span-2">
                <Field label="Notes">
                  <Textarea {...form.register('bank.notes')} rows={3} maxLength={3000} />
                </Field>
              </div>
            </div>
          ) : (
            <WalletDetails value={provider} onChange={setProvider} />
          )}
        </div>
      </div>
      <footer className="modal-footer">
        <DiscardButton onDiscard={onDone} disabled={busy} />
        <Button disabled={busy || vault.working}>
          {busy ? <Spinner /> : <Save size={16} />}Save account
        </Button>
      </footer>
    </form>
  );
}
