# Import and export CSV

Open **All entries → CSV import / export**. Choose an account. CSV files stay on your device.

## Import

1. Create an account with the correct currency and opening balance.
2. Choose **Import**, select the account, then upload a UTF-8 `.csv` file.
3. Review the preview and click **Import transactions**. Nothing is saved until you confirm. If any row is invalid, fix the file and try again; the whole import is saved together.

The first row contains column names. Order does not matter. Use a comma between columns. Quote values containing commas or line breaks; double any quotes inside quoted text. Download a ready-made example from the **Guide** tab.

| Column             | Required         | Value                                                                                                                        |
| ------------------ | ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `date`             | Yes              | `YYYY-MM-DD` or US `MM/DD/YYYY`, for example `2026-01-15`                                                                    |
| `type`             | Yes              | `credit`, `debit` or `adjustment`                                                                                            |
| `amount`           | Yes              | Decimal currency units, e.g. `12.50`. No currency symbols or thousands separators. Credits/debits must be positive.          |
| `description`      | Yes              | Up to 240 characters                                                                                                         |
| `reference`        | No               | Up to 120 characters                                                                                                         |
| `notes`            | No               | Up to 3,000 characters; quoted multiline text is supported                                                                   |
| `currency`         | No               | Must match the selected account, e.g. `USD`                                                                                  |
| `previous_balance` | Adjustments only | Signed decimal balance before the correction                                                                                 |
| `new_balance`      | Adjustments only | Signed decimal balance after the correction                                                                                  |
| `status`           | No               | `pending` for money still to receive or pay; leave blank for completed entries. For pending entries, `date` is the due date. |
| `person`           | No               | Whose money it is, e.g. `Sara`. Leave blank to use the account's person (you, unless the account says otherwise).            |

An adjustment amount must equal `new_balance - previous_balance`. Ordinary credits and debits leave both balance columns blank. Amounts must match the currency's decimal precision: USD has two places, JPY has zero, KWD has three. Dates must be real calendar dates.

```csv
date,type,amount,description,reference,notes,currency
2026-01-15,credit,1500.00,Paycheck,,,USD
01/16/2026,debit,12.50,"Lunch, coffee",Receipt-01,,USD
```

Each import supports **1–1,000 transactions** and a maximum **5 MB** file. Extra or duplicate columns are rejected. Imports create new transactions; they do not update existing entries, accounts or opening balances.

**Skip exact matches** is enabled by default. It compares date, type, status, amount, description, reference, notes and adjustment balances against the selected account and earlier rows in the same file. Turn it off to retain legitimate identical payments. Importing the same file with it off creates duplicates.

## Export

Choose **Export**, select an account and click **Export transactions**, then confirm and choose a new filename. This exports all transactions in that account, including adjustments, regardless of the transaction page's filters. Archived accounts can be exported too. The file uses the columns above and can be imported into an account with the same currency.

CSV files are readable. They exclude bank details, account opening balances, preferences and encryption keys. Keep them private. Text that could be interpreted as a spreadsheet formula receives a protective apostrophe; VaultLedger removes its own protective prefix when importing.

For a complete encrypted copy, use **Settings → Save backup** and keep the recovery key separately. CSV is for transaction exchange; an encrypted backup is for full-vault recovery.
