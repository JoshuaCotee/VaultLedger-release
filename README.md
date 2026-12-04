<div align="center">

# VaultLedger

### Your money. Your records. Your control.

An offline Windows ledger that keeps your records on your PC and protects them with post-quantum cryptography.

**[Download for Windows](https://github.com/JoshuaCotee/VaultLedger-release/releases/latest/download/VaultLedger-Windows-x64-Setup.exe)** · **[Buy me a coffee](#support-vaultledger)** · **[Developer](https://joshuacote.net)**

Windows 10/11 · 64-bit · US English / USD defaults

</div>

![VaultLedger on Windows](docs/images/windows-ledger.png)

## A little more control over your money

- **Everything stays local.** No account registration, cloud database or subscription. Your records work offline.
- **Post-quantum protection.** ML-KEM-1024 and AES-256-GCM protect saved vaults, backups and statement files.
- **Your kind of account.** Banks, cash, Cash App, PayPal, Stripe, Venmo, Wise, mobile wallets, crypto wallets and custom types. Upload your own logos.
- **Faster entry.** Built-in amount calculator, save-and-add-another, multiple dates and bulk spreadsheet paste.
- **Bring your records.** CSV import with a preview, exact-match checks and a downloadable template. Export transactions anytime. [CSV guide](docs/CSV.md).
- **Clear reports.** Searchable transactions, monthly statements and reconciliation, with exact currency arithmetic.
- **Make it yours.** Name, theme and 165 ISO currencies and fund units, with their symbols and decimal precision.
- **A private workspace.** PIN or Windows Hello, automatic locking, a five-minute grace period when switching away, and an optional warning sound.

New installations contain no accounts, transactions or personal details. Only support/donation links are preconfigured.

## Start in a few minutes

1. Download and run the installer. Choose where to install it.
2. Choose a drive or folder for your encrypted data.
3. Set a vault PIN or enable Windows Hello. Save the generated recovery key somewhere safe.
4. Enter your name, confirm USD or choose another currency, and pick a theme. Add your first account.

The app and fonts are bundled locally. WebView2 may need an initial download if Windows does not already have it. The installer is currently unsigned; checksums are available on the [release page](https://github.com/JoshuaCotee/VaultLedger-release/releases/latest).

## Post-quantum, in plain language

VaultLedger uses **ML-KEM-1024**, standardized in [NIST FIPS 203](https://csrc.nist.gov/pubs/fips/203/final), to establish an encryption key for each saved vault snapshot. **AES-256-GCM** encrypts and authenticates the snapshot. Fresh random vault keys come from the operating system; there is no shared key hidden in the source code.

Reading the code does not reveal your key. A new vault receives independent keys. Updating or reinstalling over an existing vault preserves its keys and records.

Post-quantum cryptography is designed to resist known attacks using future quantum computers. It does not require a quantum computer. VaultLedger has not undergone an independent security audit or FIPS validation, and cannot protect an unlocked PC from malware. Read the [security details](docs/security.md).

## Back up your vault

Use **Settings → Save backup** regularly. Keep the `.vlvault` backup and your `.key` recovery file in separate protected locations. Together they can restore your records on another Windows PC; anyone holding both can read them. Losing both device access and your recovery key means losing access to your vault.

On a fresh installation, choose **Restore a backup**. If a chosen drive is disconnected, reconnect it to reopen the existing vault.

Updates preserve your records, device unlock and recovery key.

## Share only what you choose

Choose an account and date range under **Share files**. VaultLedger saves an encrypted `.vlshare` statement and a separate `.vlkey`. Send the key through a separate channel. The recipient can open both in VaultLedger. Bank details are excluded. Files do not update automatically and cannot be revoked after delivery.

## Support VaultLedger

If VaultLedger helps you, buy me a coffee. In the app, **Buy me a coffee** opens the support options.

| Method         | Address or link                             |
| -------------- | ------------------------------------------- |
| Cash App       | [$payJoshuaC](https://cash.app/$payJoshuaC) |
| Litecoin (LTC) | `Lc8tHBWm9iTCLBECWnKKsEDzZv4TwQ5F2x`        |
| Bitcoin (BTC)  | `1jAQNepKYCXLbG8j9QRutMvbSpvwJiH2K`         |

[Developer — Joshua Cote](https://joshuacote.net)

[Windows and recovery guide](docs/windows.md) · [Security](docs/security.md) · [Build documentation](docs/DEVELOPMENT.md)
