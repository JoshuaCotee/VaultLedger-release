'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { useVault } from '../vault/context';
import { Button } from '../ui/button';
import { Checkbox, Confirm, Field, Input, Modal, Select } from '../ui/controls';
import {
  csvColumns,
  csvLimit,
  csvTemplate,
  parseTransactionCsv,
  transactionCsv,
  uniqueCsvEntries,
} from '@/lib/ledger/csv';
import type { TransactionData } from '@/lib/ledger/model';
import { decimalMoney } from '@/lib/ledger/calculate';
import { native } from '@/lib/desktop/native';

export function CsvDialog({ onClose }: { onClose: () => void }) {
  const v = useVault();
  const [tab, setTab] = useState('import'),
    [accountId, setAccountId] = useState(v.accounts.find((a) => !a.archived)?.id || ''),
    [entries, setEntries] = useState<TransactionData[]>([]),
    [filename, setFilename] = useState(''),
    [error, setError] = useState(''),
    [skip, setSkip] = useState(true),
    [busy, setBusy] = useState(false);
  const account = v.accounts.find((a) => a.id === accountId);
  const existing = v.transactions.filter((t) => t.accountId === accountId);
  const pending = skip ? uniqueCsvEntries(entries, existing) : entries;
  async function saveCsv(csv: string, template = false) {
    const saved = await native<boolean>('csv_export', { csv, template });
    if (saved) toast.success(template ? 'Template saved.' : 'CSV saved.');
  }
  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
      title="Import and export CSV"
      wide
    >
      <div className="modal-body csv-body">
        <div className="csv-tabs" role="group" aria-label="CSV options">
          {['import', 'export', 'guide'].map((value) => (
            <Button
              key={value}
              variant={tab === value ? 'default' : 'secondary'}
              aria-pressed={tab === value}
              onClick={() => setTab(value)}
            >
              {value[0].toUpperCase() + value.slice(1)}
            </Button>
          ))}
        </div>
        {tab !== 'guide' && (
          <Field label="CSV account">
            <Select
              value={accountId}
              disabled={busy}
              onChange={(e) => {
                setAccountId(e.target.value);
                setEntries([]);
                setFilename('');
                setError('');
              }}
            >
              <option value="">Choose an account</option>
              {v.accounts
                .filter((a) => tab === 'export' || !a.archived)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.person ? `${a.person}: ` : ''}
                    {a.name} · {a.currency}
                    {a.archived ? ' (archived)' : ''}
                  </option>
                ))}
            </Select>
          </Field>
        )}
        {tab === 'import' && (
          <>
            <p className="muted">
              Choose a CSV, review it, then import. Files stay on this device.
            </p>
            <Field label="CSV file" hint={filename || undefined}>
              <Input
                type="file"
                accept=".csv,text/csv"
                disabled={!account || account.archived || busy}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  setError('');
                  setEntries([]);
                  if (!file || !account) return;
                  setFilename(file.name);
                  if (file.size > csvLimit) {
                    setError('Choose a CSV smaller than 5 MB.');
                    return;
                  }
                  setBusy(true);
                  try {
                    setEntries(parseTransactionCsv(await file.text(), account.currency));
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Unable to read this CSV.');
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </Field>
            <label className="csv-check">
              <Checkbox checked={skip} onChange={(e) => setSkip(e.target.checked)} /> Skip exact
              matches
            </label>
            {entries.length > 0 && (
              <>
                <p role="status">
                  {pending.length} to import · {entries.length - pending.length} matches skipped
                </p>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th>Amount</th>
                        <th>Description</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pending.slice(0, 10).map((t, i) => (
                        <tr key={i}>
                          <td>{t.date}</td>
                          <td>{t.type}</td>
                          <td>{decimalMoney(t.amount, account!.currency)}</td>
                          <td>{t.description}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {pending.length > 10 && <p className="hint">Showing the first 10 rows.</p>}
                <Button
                  disabled={
                    busy ||
                    v.working ||
                    !pending.length ||
                    !v.saveBatch ||
                    !account ||
                    account.archived
                  }
                  onClick={async () => {
                    if (!account || !v.saveBatch) return;
                    setBusy(true);
                    setError('');
                    try {
                      await v.saveBatch(pending, account);
                      toast.success(`${pending.length} transactions imported.`);
                      onClose();
                    } catch (err) {
                      setError(
                        err instanceof Error ? err.message : 'Import failed. Nothing was saved.',
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Import {pending.length} transactions
                </Button>
              </>
            )}
          </>
        )}
        {tab === 'export' && (
          <>
            <p className="muted">
              Export all {existing.length} transactions in this account. Bank details and keys are
              excluded.
            </p>
            <Confirm
              title="Save a readable CSV?"
              description="Anyone with this CSV can read these transactions. Store it somewhere private."
              actionLabel="Save CSV"
              tone="warning"
              onConfirm={async () => {
                if (account) await saveCsv(transactionCsv(existing, account.currency));
              }}
            >
              <Button variant="secondary" disabled={!account || v.working}>
                Export transactions
              </Button>
            </Confirm>
            <p className="hint">For a complete encrypted copy, use Settings → Save backup.</p>
          </>
        )}
        {tab === 'guide' && (
          <>
            <p>
              Import up to 1,000 transactions per CSV (5 MB). Create an account first, then select
              it here.
            </p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Column</th>
                    <th>Format</th>
                  </tr>
                </thead>
                <tbody>
                  {csvColumns.map((c, i) => (
                    <tr key={c}>
                      <td>
                        <code>{c}</code>
                        {i < 4 ? ' *' : ''}
                      </td>
                      <td>
                        {
                          [
                            'YYYY-MM-DD or MM/DD/YYYY',
                            'credit, debit or adjustment',
                            'Decimal amount, e.g. 12.50. No symbols or commas.',
                            'Required text, up to 240 characters',
                            'Optional text, up to 120 characters',
                            'Optional text, up to 3,000 characters',
                            'Optional. Must match the selected account.',
                            'Required for adjustments. Balance before correction.',
                            'Required for adjustments. Balance after correction.',
                            'Optional. pending for a future entry; blank for a completed entry.',
                            "Optional. Whose money it is; blank uses the account's person.",
                          ][i]
                        }
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="hint">
              * Required. Credits and debits use positive amounts. Adjustments use the signed
              difference between the two balances. Quote text containing commas or line breaks.
            </p>
            <p className="hint">
              Exact matches compare date, type, status, amount, text and adjustment balances. Turn
              off “Skip exact matches” to keep repeated payments. Re-importing with it off adds
              duplicates.
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                void saveCsv(csvTemplate(), true).catch((err) => setError(err.message));
              }}
            >
              Save CSV template
            </Button>
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
      <footer className="modal-footer">
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          Close
        </Button>
      </footer>
    </Modal>
  );
}
