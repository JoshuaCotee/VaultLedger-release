'use client';
import { useState, useMemo } from 'react';
import {
  useTable,
  tableFeatures,
  rowSortingFeature,
  rowPaginationFeature,
  createSortedRowModel,
  createPaginatedRowModel,
  sortFn_text,
  flexRender,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import {
  Check,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Trash2,
  ReceiptText,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Transaction, Account } from '@/lib/ledger/model';
import { displayMoney } from '@/lib/ledger/calculate';
import { dateLabel } from '@/lib/utils';
import { entryLabel, entryTone } from '@/lib/ledger/labels';
import { useSettle } from './use-settle';
import { EntryIcon } from './entry-icon';
import { entryPerson, personRow } from '@/lib/ledger/people';
import { Button } from '../ui/button';
import { Badge, Checkbox, Confirm, Empty, Modal } from '../ui/controls';
import { EntriesDialog } from './entries-dialog';
import { useVault } from '@/components/vault/context';
const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { text: sortFn_text },
});
function accountMoney(value: string | bigint, currency?: string) {
  return currency ? displayMoney(value, currency) : '—';
}
export type LedgerRow = Transaction & { runningBalance?: string };
export function TransactionTable({
  rows,
  accounts,
  readOnly = false,
  showBalance = false,
  onDelete,
  onSettle,
}: {
  rows: LedgerRow[];
  accounts: Account[];
  readOnly?: boolean;
  showBalance?: boolean;
  onDelete?: (t: Transaction) => Promise<void>;
  onSettle?: (t: Transaction) => Promise<void>;
}) {
  const [sorting, setSorting] = useState<SortingState>([{ id: 'date', desc: true }]),
    [edit, setEdit] = useState<Transaction[]>([]),
    [selected, setSelected] = useState<Set<string>>(new Set()),
    [detail, setDetail] = useState<Transaction>();
  const columns = useMemo<ColumnDef<typeof features, LedgerRow>[]>(
    () => [
      ...(!readOnly
        ? [
            {
              id: 'select',
              header: '',
              enableSorting: false,
              cell: (c: { row: { original: LedgerRow } }) =>
                c.row.original.type === 'adjustment' ? null : (
                  <Checkbox
                    aria-label={`Select ${c.row.original.description}`}
                    checked={selected.has(c.row.original.id)}
                    onChange={(e) =>
                      setSelected((all) => {
                        const next = new Set(all);
                        if (e.target.checked) next.add(c.row.original.id);
                        else next.delete(c.row.original.id);
                        return next;
                      })
                    }
                  />
                ),
            } as ColumnDef<typeof features, LedgerRow>,
          ]
        : []),
      {
        accessorKey: 'date',
        header: 'Date',
        cell: (c) => <span className="date-cell">{dateLabel(c.row.original.date)}</span>,
      },
      {
        accessorKey: 'description',
        header: 'Description',
        cell: (c) => (
          <div className="transaction-description">
            <EntryIcon entry={c.row.original} />
            <span>
              <strong>{c.row.original.description}</strong>
              {(!showBalance || c.row.original.reference) && (
                <span>
                  {!showBalance
                    ? accounts.find((a) => a.id === c.row.original.accountId)?.name
                    : c.row.original.reference}
                </span>
              )}
            </span>
          </div>
        ),
      },
      {
        accessorKey: 'type',
        header: 'Type',
        cell: (c) => <Badge tone={entryTone(c.row.original)}>{entryLabel(c.row.original)}</Badge>,
      },
      {
        id: 'credit',
        header: 'Credit',
        cell: (c) => {
          const t = c.row.original,
            a = accounts.find((a) => a.id === t.accountId);
          return t.type === 'credit' || (t.type === 'adjustment' && BigInt(t.amount) > 0n) ? (
            <span className="money credit-text">{accountMoney(t.amount, a?.currency)}</span>
          ) : (
            <span className="muted">—</span>
          );
        },
      },
      {
        id: 'debit',
        header: 'Debit',
        cell: (c) => {
          const t = c.row.original,
            a = accounts.find((a) => a.id === t.accountId);
          return t.type === 'debit' || (t.type === 'adjustment' && BigInt(t.amount) < 0n) ? (
            <span className="money debit-text">
              {accountMoney(BigInt(t.amount) < 0n ? -BigInt(t.amount) : t.amount, a?.currency)}
            </span>
          ) : (
            <span className="muted">—</span>
          );
        },
      },
      ...(showBalance
        ? [
            {
              id: 'balance',
              header: 'Balance',
              cell: (c: { row: { original: LedgerRow } }) => (
                <span className="money">
                  {accountMoney(
                    c.row.original.runningBalance || '0',
                    accounts.find((a) => a.id === c.row.original.accountId)?.currency,
                  )}
                </span>
              ),
            } as ColumnDef<typeof features, LedgerRow>,
          ]
        : []),
      ...(!readOnly
        ? [
            {
              id: 'actions',
              header: '',
              cell: (c: { row: { original: LedgerRow } }) => (
                <div className="row-actions">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`View ${c.row.original.description}`}
                    onClick={() => setDetail(c.row.original)}
                  >
                    <Eye size={16} />
                  </Button>
                  {c.row.original.type !== 'adjustment' &&
                    !accounts.find((a) => a.id === c.row.original.accountId)?.archived && (
                      <>
                        {onSettle && c.row.original.status === 'pending' && (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`${c.row.original.type === 'credit' ? 'Mark as received' : 'Mark as paid'}: ${c.row.original.description}`}
                            title={
                              c.row.original.type === 'credit' ? 'Mark as received' : 'Mark as paid'
                            }
                            onClick={() =>
                              void onSettle(c.row.original).catch((e) =>
                                toast.error(e instanceof Error ? e.message : 'Unable to save.'),
                              )
                            }
                          >
                            <Check size={16} />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Edit ${c.row.original.description}`}
                          onClick={() => setEdit([c.row.original])}
                        >
                          <Pencil size={15} />
                        </Button>
                        {onDelete && (
                          <Confirm
                            title="Delete transaction?"
                            description="Balances update. A private record of the change is kept."
                            onConfirm={async () => {
                              try {
                                await onDelete(c.row.original);
                                toast.success('Transaction deleted');
                              } catch (e) {
                                throw e;
                              }
                            }}
                          >
                            <Button
                              variant="destructive"
                              size="icon"
                              aria-label={`Delete ${c.row.original.description}`}
                            >
                              <Trash2 size={15} />
                            </Button>
                          </Confirm>
                        )}
                      </>
                    )}
                </div>
              ),
            } as ColumnDef<typeof features, LedgerRow>,
          ]
        : []),
    ],
    [accounts, readOnly, showBalance, onDelete, onSettle, selected],
  );
  const table = useTable({
    features,
    data: rows,
    columns,
    defaultColumn: { sortFn: 'text' },
    state: { sorting },
    onSortingChange: setSorting,
    initialState: { pagination: { pageIndex: 0, pageSize: 10 } },
  });
  if (!rows.length)
    return (
      <Empty icon={ReceiptText} title="No transactions to show" description="Try other filters." />
    );
  const picked = rows.filter((r) => selected.has(r.id));
  const rowTint = (t: LedgerRow) =>
    personRow(
      entryPerson(
        t,
        accounts.find((a) => a.id === t.accountId),
      ),
    );
  return (
    <>
      {picked.length > 0 && (
        <div className="selection-bar" role="region" aria-label="Selected entries">
          <span>{picked.length} selected</span>
          <Button size="small" onClick={() => setEdit(picked)}>
            <Pencil size={15} /> Edit {picked.length === 1 ? 'entry' : `${picked.length} entries`}
          </Button>
          <Button size="small" variant="ghost" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
        </div>
      )}
      <div className="table-scroll">
        <table className="ledger-table">
          <caption className="sr-only">Transaction ledger</caption>
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => (
                  <th key={header.id} scope="col">
                    {header.column.getCanSort() ? (
                      <button
                        className="table-sort"
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        <ArrowUpDown size={13} />
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                style={rowTint(row.original).style}
                className={
                  [
                    row.original.status === 'pending' ? 'pending-row' : '',
                    rowTint(row.original).className || '',
                  ].join(' ') || undefined
                }
              >
                {row.getAllCells().map((cell) => (
                  <td
                    key={cell.id}
                    data-label={
                      typeof cell.column.columnDef.header === 'string'
                        ? cell.column.columnDef.header
                        : ''
                    }
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <footer className="table-footer">
        <span>
          {rows.length} transaction{rows.length !== 1 ? 's' : ''}
        </span>
        <div>
          <span>
            Page {table.state.pagination.pageIndex + 1} of {table.getPageCount()}
          </span>
          <Button
            variant="secondary"
            size="icon"
            aria-label="Previous page"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            <ChevronLeft size={16} />
          </Button>
          <Button
            variant="secondary"
            size="icon"
            aria-label="Next page"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            <ChevronRight size={16} />
          </Button>
        </div>
      </footer>
      {!readOnly && (
        <EntriesDialog
          start={edit.length ? { mode: 'edit', entries: edit } : null}
          onClose={() => {
            setEdit([]);
            setSelected(new Set());
          }}
        />
      )}
      <Modal
        open={Boolean(detail)}
        onOpenChange={(open) => {
          if (!open) setDetail(undefined);
        }}
        title="Transaction details"
      >
        <div className="detail-list">
          {detail &&
            Object.entries({
              Description: detail.description,
              Type: entryLabel(detail),
              Amount: accountMoney(
                detail.amount,
                accounts.find((a) => a.id === detail.accountId)?.currency,
              ),
              [detail.status === 'pending' ? 'Due date' : 'Date']: dateLabel(detail.date),
              Reference: detail.reference || '—',
              Notes: detail.notes || '—',
              'Transaction ID': detail.id,
              Created: new Date(detail.createdAt).toLocaleString('en-US'),
              Modified: new Date(detail.updatedAt).toLocaleString('en-US'),
              ...(detail.reconciliation
                ? {
                    'Previous balance': accountMoney(
                      detail.reconciliation.previousBalance,
                      accounts.find((a) => a.id === detail.accountId)?.currency,
                    ),
                    'Reconciled balance': accountMoney(
                      detail.reconciliation.newBalance,
                      accounts.find((a) => a.id === detail.accountId)?.currency,
                    ),
                  }
                : {}),
            }).map(([label, value]) => (
              <div className="detail-row" key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
        </div>
      </Modal>
    </>
  );
}
export function PrivateTransactionTable(
  props: Omit<React.ComponentProps<typeof TransactionTable>, 'accounts' | 'onDelete'>,
) {
  const v = useVault(),
    settle = useSettle();
  return (
    <TransactionTable
      {...props}
      accounts={v.accounts}
      onDelete={v.deleteTransaction}
      onSettle={settle}
    />
  );
}
