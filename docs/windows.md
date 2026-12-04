# Windows guide

Download the [latest Windows x64 installer](https://github.com/JoshuaCotee/VaultLedger-release/releases/latest/download/VaultLedger-Windows-x64-Setup.exe). It supports Windows 10/11. The interactive installer offers a destination drive/folder. The app separately asks for its encrypted data folder on first launch. Keep removable drives connected while using it.

## Unlock and lock

New vaults use Windows Hello or a 6–12 digit vault PIN. There is no online account or separate encryption password. Windows Hello opens the Windows verification dialog; the vault PIN belongs to VaultLedger. Settings lets you change unlock, with current-PIN/Windows verification required.

Manual lock asks for confirmation. Automatic lock does not. Switching away starts a five-minute grace period; returning cancels it. Inactivity duration is configurable. The optional warning sounds 15 seconds before locking.

## Recovery

Setup saves `VaultLedger-Recovery.key`; do not overwrite an older recovery key with a different vault's key. Save encrypted `.vlvault` backups from Settings. Protect the recovery key separately. On a fresh installation, select Restore a backup, choose the backup and its matching key, then enroll device unlock.

If PIN attempts are exhausted or device unlock is unavailable, use the recovery key on the lock screen. In Settings, choose Use recovery key while changing device unlock to reset a forgotten PIN. Restoring on a fresh device also permits a new unlock method.

## Updates

Install a newer public release over your current installation to keep its data and recovery key. The public app has its own Windows installation and encrypted data folder. It starts with an empty vault and never imports accounts automatically.

## Locations

The chosen data folder holds `vaultledger-local.sqlite` and its SQLite journal files. Windows' app configuration folder holds a small `data-location.json` pointer; UI cache remains in the Windows profile. If a selected drive is missing, the app asks you to reconnect it instead of silently creating a replacement vault.

The installer and UI resources are bundled. Windows may download WebView2 during installation if absent. After setup, the ledger works offline. Opening donation/download links uses your normal browser and an internet connection.
