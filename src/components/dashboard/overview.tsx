'use client';
import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Landmark, Pencil, Plus, ReceiptText } from 'lucide-react';
import { useVault } from '@/components/vault/context';
import type { Account, Transaction } from '@/lib/ledger/model';
import {
  balance,
  displayMoney,
  isPending,
  monthRange,
  pendingTotals,
  report,
} from '@/lib/ledger/calculate';
import { entryLabel } from '@/lib/ledger/labels';
import { monthLabel, today } from '@/lib/utils';
import { MonthPicker } from '../layout/page';
import { TopbarActions } from '../layout/topbar-slot';
import { PersonSwitch, usePersonView } from '../layout/person-view';
import { entryPerson, hasMoneyIn, personRow, personView } from '@/lib/ledger/people';
import { Button } from '../ui/button';
import { Empty } from '../ui/controls';
import { EntriesDialog, type EntriesStart } from '../transactions/entries-dialog';
import { AccountForm } from '../accounts/account-form';
import { useSettle } from '../transactions/use-settle';
import { EntryIcon } from '../transactions/entry-icon';
import { CopyNumber } from '../ui/copy-number';
import { OwedCard, SettleDialog } from './owed';
import { isIou, paidForPerson } from '@/lib/ledger/iou';
import { toast } from 'sonner';
type Filter = 'all' | 'credit' | 'debit';
const DAY = 86_400_000;
function greeting() {
  const hour = new Date().getHours();
  return hour < 5
    ? 'Good evening'
    : hour < 12
      ? 'Good morning'
      : hour < 18
        ? 'Good afternoon'
        : 'Good evening';
}
/** "Tuesday, 8 December" */
function longDate(date: Date) {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-US', options).format(date);
  return `${part({ weekday: 'long' })}, ${date.getDate()} ${part({ month: 'long' })}`;
}
function shortDate(date: string, now: string) {
  if (date === now) return 'Today';
  const days = Math.round((Date.parse(now) - Date.parse(date)) / DAY);
  if (days === 1) return 'Yesterday';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`));
}
/** "today", "tomorrow", "in 3 days", "Dec 20", or "overdue 2 days". */
function dueText(date: string, now: string) {
  const days = Math.round((Date.parse(date) - Date.parse(now)) / DAY);
  if (days < 0) return days === -1 ? 'overdue 1 day' : `overdue ${-days} days`;
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days <= 7) return `in ${days} days`;
  return shortDate(date, now);
}
/** The currency most of the active accounts use. Totals are shown in it. */
function mainCurrency(accounts: Account[]) {
  const counts = new Map<string, number>();
  for (const a of accounts) counts.set(a.currency, (counts.get(a.currency) || 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}
function splitMoney(value: string | bigint, currency: string) {
  const text = displayMoney(value, currency),
    dot = text.lastIndexOf('.');
  return dot > 0 ? [text.slice(0, dot), text.slice(dot)] : [text, ''];
}
export function Overview() {
  const v = useVault(),
    settle = useSettle(),
    now = today(),
    [month, setMonth] = useState(now.slice(0, 7)),
    [sheet, setSheet] = useState<EntriesStart | null>(null),
    [creatingAccount, setCreatingAccount] = useState(false),
    [filter, setFilter] = useState<Filter>('all'),
    [settleOne, setSettleOne] = useState<Transaction>();
  const { person } = usePersonView();
  const active = useMemo(
    () => v.accounts.filter((a) => !a.archived && hasMoneyIn(a, v.transactions, person)),
    [v.accounts, v.transactions, person],
  );
  const data = useMemo(() => {
    // Each account narrowed to the chosen person's money (the whole account for Everyone).
    const views = new Map(
      active.map((a) => [
        a.id,
        personView(
          a,
          v.transactions.filter((t) => t.accountId === a.id),
          person,
        ),
      ]),
    );
    const entries = [...views.values()].flatMap((x) => x.transactions),
      currency = mainCurrency(active),
      range = monthRange(month);
    const totals = new Map<string, bigint>();
    for (const { account: a, transactions } of views.values())
      totals.set(a.currency, (totals.get(a.currency) || 0n) + BigInt(balance(a, transactions)));
    let received = 0n,
      paid = 0n,
      receivedCount = 0,
      paidCount = 0;
    for (const { account: a, transactions } of views.values()) {
      if (a.currency !== currency) continue;
      // Moving money between people is not income or spending for the vault as a whole.
      const counted = person === null ? transactions.filter((t) => !t.move) : transactions;
      const r = report(a, counted, range.from, range.to);
      received += BigInt(r.credits);
      paid += BigInt(r.debits);
      for (const t of r.transactions)
        if (t.type === 'credit') receivedCount++;
        else if (t.type === 'debit') paidCount++;
    }
    const pending = entries
        .filter(isPending)
        .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)),
      mainIds = new Set(active.filter((a) => a.currency === currency).map((a) => a.id)),
      open = pendingTotals(pending.filter((t) => mainIds.has(t.accountId))),
      // In one person's view, what others paid for them is their spending too.
      paidFor =
        person === null
          ? []
          : paidForPerson(
              v.transactions.filter(
                (t) => v.accounts.find((a) => a.id === t.accountId)?.currency === currency,
              ),
              v.accounts,
              person,
              range.from,
              range.to,
            ),
      recent = [
        ...entries.filter((t) => !isPending(t) && t.date >= range.from && t.date <= range.to),
        ...paidFor,
      ].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    for (const t of paidFor) {
      paid += BigInt(t.amount);
      paidCount++;
    }
    const main = totals.get(currency || '') || 0n;
    return {
      currency,
      main,
      others: [...totals].filter(([c]) => c !== currency),
      received,
      paid,
      receivedCount,
      paidCount,
      pending,
      open,
      recent,
      paidForIds: new Set(paidFor.map((t) => t.id)),
      after: main + BigInt(open.toReceive) - BigInt(open.toPay),
      todayCount: entries.filter((t) => !isPending(t) && t.date === now).length,
    };
  }, [active, v.accounts, v.transactions, month, now, person]);
  const account = (t: Transaction) => v.accounts.find((a) => a.id === t.accountId);
  const name = v.preferences?.name.trim().split(/\s+/)[0];
  const rows = data.recent.filter((t) => filter === 'all' || t.type === filter).slice(0, 8);
  const flow = data.received + data.paid;
  const nextDue = (type: 'credit' | 'debit') =>
    data.pending.find((t) => t.type === type && account(t)?.currency === data.currency);
  const isThisMonth = month === now.slice(0, 7);
  return (
    <div className="ov">
      <header className="ov-head">
        <div>
          <h1 className="ov-greeting">
            {greeting()}
            {name ? `, ${name}` : ''}
          </h1>
          <p className="muted">
            {longDate(new Date())} · {data.todayCount} {data.todayCount === 1 ? 'entry' : 'entries'}{' '}
            today · {data.pending.length} still open
          </p>
        </div>
        <PersonSwitch />
      </header>
      <TopbarActions>
        <MonthPicker value={month} onChange={setMonth} />
        <Button onClick={() => setSheet({ mode: 'new', type: 'credit', pending: false })}>
          <Plus size={17} /> New entry
        </Button>
      </TopbarActions>

      {!active.length || !data.currency ? (
        <div className="card">
          <Empty
            icon={Landmark}
            title="No accounts yet"
            description="Add a bank, wallet or cash account."
          >
            <Button onClick={() => setCreatingAccount(true)}>
              <Plus size={16} /> Add an account
            </Button>
          </Empty>
        </div>
      ) : (
        <>
          <div className="ov-top">
            <section className="ov-balance" aria-labelledby="ov-balance-label">
              <svg className="ov-contours" viewBox="0 0 360 260" aria-hidden="true">
                <path d="M40 200c40-60 120-40 160-90s90-70 150-40" />
                <path d="M60 220c40-50 120-30 165-80s85-60 140-35" />
                <path d="M80 240c40-40 115-25 165-70s80-50 130-30" />
                <path d="M20 180c40-70 125-50 160-100s95-80 170-50" />
                <path d="M0 160c40-80 130-60 160-110s100-90 190-60" />
                <ellipse cx="250" cy="70" rx="40" ry="22" />
                <ellipse cx="250" cy="70" rx="20" ry="10" />
              </svg>
              <span id="ov-balance-label" className="ov-balance-label">
                Balance ·{' '}
                {person === null
                  ? 'all accounts'
                  : person
                    ? `${person}'s accounts`
                    : 'your accounts'}
                {data.others.length ? ` · ${data.currency}` : ''}
              </span>
              <strong className="ov-balance-value">
                {splitMoney(data.main, data.currency)[0]}
                <small>{splitMoney(data.main, data.currency)[1]}</small>
                <CopyNumber value={displayMoney(data.main, data.currency)} label="balance" />
              </strong>
              <span className="ov-balance-sub">
                In hand right now
                {data.others.map(([c, value]) => ` · ${displayMoney(value, c)}`).join('')}
              </span>
              <div className="ov-balance-actions">
                <button
                  type="button"
                  className="ov-pill"
                  aria-label="Add a credit"
                  onClick={() => setSheet({ mode: 'new', type: 'credit', pending: false })}
                >
                  <span className="ov-pill-icon in">
                    <ArrowDown size={14} strokeWidth={2.6} />
                  </span>
                  Credit
                </button>
                <button
                  type="button"
                  className="ov-pill"
                  aria-label="Add a debit"
                  onClick={() => setSheet({ mode: 'new', type: 'debit', pending: false })}
                >
                  <span className="ov-pill-icon out">
                    <ArrowUp size={14} strokeWidth={2.6} />
                  </span>
                  Debit
                </button>
              </div>
            </section>

            <section className="card ov-stack" aria-label={`${monthLabel(month)} summary`}>
              <div className="ov-figure">
                <span className="ov-key">
                  <i className="ov-dot in" />
                  Credit {isThisMonth ? 'this month' : `in ${monthLabel(month)}`}
                </span>
                <strong className="credit-text">
                  +{displayMoney(data.received, data.currency)}
                  <CopyNumber value={displayMoney(data.received, data.currency)} label="credit" />
                </strong>
                <span className="ov-note">
                  {data.receivedCount} {data.receivedCount === 1 ? 'entry' : 'entries'}
                </span>
              </div>
              <div className="ov-rule" />
              <div className="ov-figure">
                <span className="ov-key">
                  <i className="ov-dot out" />
                  Debit {isThisMonth ? 'this month' : `in ${monthLabel(month)}`}
                </span>
                <strong className="debit-text">
                  −{displayMoney(data.paid, data.currency)}
                  <CopyNumber value={displayMoney(data.paid, data.currency)} label="debit" />
                </strong>
                <span className="ov-note">
                  {data.paidCount} {data.paidCount === 1 ? 'entry' : 'entries'}
                </span>
              </div>
              <div className="ov-kept">
                <div>
                  <span>{data.received >= data.paid ? 'You kept' : 'You spent more by'}</span>
                  <strong>
                    {displayMoney(
                      data.received >= data.paid
                        ? data.received - data.paid
                        : data.paid - data.received,
                      data.currency,
                    )}
                  </strong>
                </div>
                <div className="ov-bar" aria-hidden="true">
                  <span
                    className="in"
                    style={{ flexGrow: flow ? Number((data.received * 1000n) / flow) : 1 }}
                  />
                  <span
                    className="out"
                    style={{ flexGrow: flow ? Number((data.paid * 1000n) / flow) : 1 }}
                  />
                </div>
              </div>
            </section>

            <section className="card ov-stack" aria-label="Still open">
              <div className="ov-figure">
                <span className="ov-key">
                  <i className="ov-ring in" />
                  To be received
                </span>
                <strong>
                  {displayMoney(data.open.toReceive, data.currency)}
                  <CopyNumber
                    value={displayMoney(data.open.toReceive, data.currency)}
                    label="to be received"
                  />
                </strong>
                <span className="ov-note">
                  {nextDue('credit')
                    ? `Next due ${dueText(nextDue('credit')!.date, now)}`
                    : 'Nothing expected'}
                </span>
              </div>
              <div className="ov-rule" />
              <div className="ov-figure">
                <span className="ov-key">
                  <i className="ov-ring out" />
                  To be paid
                </span>
                <strong>
                  {displayMoney(data.open.toPay, data.currency)}
                  <CopyNumber
                    value={displayMoney(data.open.toPay, data.currency)}
                    label="to be paid"
                  />
                </strong>
                <span className="ov-note">
                  {nextDue('debit')
                    ? `Next due ${dueText(nextDue('debit')!.date, now)}`
                    : 'Nothing to pay'}
                </span>
              </div>
              <p className="ov-after">
                After everything settles: <strong>{displayMoney(data.after, data.currency)}</strong>
              </p>
            </section>
            {person === null || person === '' ? (
              <OwedCard currency={data.currency} now={now} />
            ) : null}
          </div>

          <div className="ov-bottom">
            <section className="card ov-panel" aria-labelledby="ov-recent">
              <header className="ov-panel-head">
                <h2 id="ov-recent">Recent entries</h2>
                <div className="ov-tabs" role="group" aria-label="Show">
                  {(
                    [
                      ['all', 'All'],
                      ['credit', 'Credit'],
                      ['debit', 'Debit'],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={filter === value}
                      className={filter === value ? 'active' : undefined}
                      onClick={() => setFilter(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </header>
              {rows.length ? (
                <div className="ov-table-scroll">
                  <table className="ov-table">
                    <thead>
                      <tr>
                        <th scope="col">Details</th>
                        <th scope="col">Account</th>
                        <th scope="col">Date</th>
                        <th scope="col">Type</th>
                        <th scope="col" className="ov-num">
                          Amount
                        </th>
                        <th scope="col" className="ov-actions-col">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((t) => {
                        const a = account(t),
                          incoming =
                            t.type === 'credit' ||
                            (t.type === 'adjustment' && BigInt(t.amount) > 0n),
                          amount = BigInt(t.amount) < 0n ? -BigInt(t.amount) : BigInt(t.amount),
                          detail = t.reference || t.notes.split('\n')[0];
                        return (
                          <tr key={t.id} {...personRow(entryPerson(t, a))}>
                            <td>
                              <div className="ov-detail">
                                <EntryIcon entry={t} />
                                <span className="ov-what">
                                  <strong>
                                    {t.description}
                                    {person === null && entryPerson(t, a) && (
                                      <span
                                        className="person-chip has-person"
                                        style={personRow(entryPerson(t, a)).style}
                                      >
                                        {entryPerson(t, a)}
                                      </span>
                                    )}
                                    {data.paidForIds.has(t.id) && (
                                      <span className="person-chip">
                                        paid by{' '}
                                        {entryPerson(t, a) || (name ? `${name} (you)` : 'you')}
                                      </span>
                                    )}
                                  </strong>
                                  {detail && <span>{detail}</span>}
                                </span>
                              </div>
                            </td>
                            <td className="ov-meta">{a?.name}</td>
                            <td className="ov-meta">{shortDate(t.date, now)}</td>
                            <td>
                              <span className={`badge badge-${incoming ? 'credit' : 'debit'}`}>
                                {entryLabel(t)}
                              </span>
                            </td>
                            <td
                              className={`ov-num money ${incoming ? 'credit-text' : 'debit-text'}`}
                            >
                              {incoming ? '+' : '−'}
                              {a ? displayMoney(amount, a.currency) : ''}
                            </td>
                            <td className="ov-actions-col">
                              <button
                                type="button"
                                className="ov-quick"
                                aria-label={`Edit ${t.description}`}
                                title="Edit"
                                disabled={v.working || a?.archived}
                                onClick={() => setSheet({ mode: 'edit', entries: [t] })}
                              >
                                <Pencil size={14} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty
                  icon={ReceiptText}
                  title="Nothing here yet"
                  description={`No ${filter === 'credit' ? 'credits' : filter === 'debit' ? 'debits' : 'entries'} in ${monthLabel(month)}.`}
                />
              )}
            </section>

            <section className="card ov-panel" aria-labelledby="ov-upcoming">
              <header className="ov-panel-head">
                <h2 id="ov-upcoming">Coming up</h2>
                <span className="ov-note">Tick it when it&apos;s settled</span>
              </header>
              {data.pending.length ? (
                <ul className="ov-upcoming">
                  {data.pending.slice(0, 6).map((t) => {
                    const a = account(t),
                      incoming = t.type === 'credit',
                      overdue = t.date < now;
                    return (
                      <li key={t.id} {...personRow(entryPerson(t, a))}>
                        <button
                          type="button"
                          className={`ov-tick ${incoming ? 'in' : 'out'}`}
                          aria-label={`${incoming ? 'Mark as received' : 'Mark as paid'}: ${t.description}`}
                          title={incoming ? 'Mark as received' : 'Mark as paid'}
                          disabled={v.working || a?.archived}
                          onClick={() =>
                            isIou(t)
                              ? setSettleOne(t)
                              : void settle(t).catch((e) =>
                                  toast.error(e instanceof Error ? e.message : 'Unable to save.'),
                                )
                          }
                        >
                          <Check size={13} strokeWidth={3} />
                        </button>
                        <span className="ov-date" aria-hidden="true">
                          <strong>{Number(t.date.slice(8))}</strong>
                          <span>
                            {new Intl.DateTimeFormat('en-US', {
                              month: 'short',
                              timeZone: 'UTC',
                            }).format(new Date(`${t.date}T12:00:00Z`))}
                          </span>
                        </span>
                        <span className="ov-what">
                          <strong>{t.description}</strong>
                          <span className={overdue ? 'ov-overdue' : undefined}>
                            {overdue
                              ? `Overdue ${dueText(t.date, now).slice(8)}`
                              : incoming
                                ? 'To be received'
                                : 'To be paid'}
                            {a ? ` · ${a.name}` : ''}
                            {person === null && entryPerson(t, a) ? ` · ${entryPerson(t, a)}` : ''}
                          </span>
                        </span>
                        <strong className={`ov-due ${incoming ? 'in' : 'out'}`}>
                          {incoming ? '+' : '−'}
                          {a ? displayMoney(t.amount, a.currency) : ''}
                        </strong>
                        <button
                          type="button"
                          className="ov-quick"
                          aria-label={`Edit ${t.description}`}
                          title="Edit"
                          disabled={v.working || a?.archived}
                          onClick={() => setSheet({ mode: 'edit', entries: [t] })}
                        >
                          <Pencil size={14} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="ov-empty">Nothing waiting to be paid or received.</p>
              )}
              <button
                type="button"
                className="ov-add"
                onClick={() => setSheet({ mode: 'new', type: 'debit', pending: true })}
              >
                <Plus size={15} /> Add something to pay or receive
              </button>
            </section>
          </div>
        </>
      )}
      <EntriesDialog start={sheet} onClose={() => setSheet(null)} />
      <AccountForm open={creatingAccount} onOpenChange={setCreatingAccount} />
      <SettleDialog
        title={settleOne ? settleOne.description.split(' · ')[0] : ''}
        items={settleOne ? [settleOne] : []}
        currency={settleOne ? account(settleOne)?.currency || 'USD' : 'USD'}
        onClose={() => setSettleOne(undefined)}
      />
    </div>
  );
}
