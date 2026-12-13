# VaultLedger for macOS

The universal disk image supports Apple silicon and Intel Macs running macOS 13 or later.

[Download the macOS installer](https://github.com/JoshuaCotee/VaultLedger-release/releases/download/v1.1.0/VaultLedger-macOS-Universal.dmg) and [its SHA-256 checksum](https://github.com/JoshuaCotee/VaultLedger-release/releases/download/v1.1.0/VaultLedger-macOS-Universal.dmg.sha256). The 1.1.0 Mac build is ad hoc signed and has no Apple notarization. macOS may block the download from opening.

To verify the download, open Terminal in the folder containing both files and run `shasum -a 256 -c VaultLedger-macOS-Universal.dmg.sha256`.

## Build the disk image

Install Node.js 22, Xcode Command Line Tools and stable Rust with rustup. Run these commands from the repository root on a Mac.

```sh
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm ci
npm run desktop:build
cd artifacts
shasum -a 256 -c VaultLedger-macOS-Universal.dmg.sha256
```

The build verifies the app signature, checks both CPU architectures and verifies the disk image before copying it to `artifacts/`. The macOS CI job also saves the DMG and its checksum as a workflow artifact.

Local builds use ad hoc signing by default. macOS may block a downloaded copy. For a public release, follow [Tauri's macOS signing and notarization guide](https://v2.tauri.app/distribute/sign/macos/) and set `APPLE_SIGNING_IDENTITY` to your Developer ID Application identity. Keep credentials outside the repository.

## Install and update

Open `VaultLedger-macOS-Universal.dmg`, drag VaultLedger to Applications, eject the disk image and open the installed app. To update, save a backup, quit VaultLedger and replace the application in Applications.

On first launch, choose the default folder or select another location. The default vault is in `~/Library/Application Support/app.vaultledger.public/VaultLedger Data/`. The parent folder holds `data-location.json`, which points to the selected folder. Keep external drives connected while using the app.

## Unlock with biometrics

VaultLedger selects Touch ID or Face ID when macOS reports an enrolled, available sensor and a Secure Enclave. Choose **Add fallback PIN** if you want a second way to unlock this Mac. Enter and confirm 4–12 digits. Then choose **Continue with Touch ID** or **Continue with Face ID**, approve the system prompt and save `VaultLedger-Recovery.key` somewhere private.

You can also choose a standalone 4–12 digit vault PIN. It’s the default when the Mac has no available biometrics.

Existing PIN vaults get a one-time offer on supported Macs. Choose **Set up Touch ID**, enter the current PIN and confirm the macOS prompt. That PIN stays available as a fallback. Cancelling leaves the vault locked and the PIN unchanged. Choose **Keep using my PIN** to skip this step.

Once enabled, biometric verification starts automatically when you open VaultLedger in the foreground. After you lock the vault, the next return to the app starts verification. If you cancel or the sensor is unavailable, enter your fallback PIN directly or use your recovery key. The automatic prompt runs once per lock screen. You can retry it manually.

You can also switch from a PIN in **Settings → Device unlock → Change**. Choose the biometric option and select **Add fallback PIN** if you want a fallback. Switching in Settings without a fallback removes PIN access.

PIN fields start hidden. Use the eye button to show or hide an individual PIN. Revealed digits hide again on submission, when you switch away or after 30 seconds.

A local build may prompt you to [authorize Keychain access again after updating](https://support.apple.com/guide/keychain-access/if-a-trusted-app-asks-for-keychain-access-kyca1331/mac). Check the app and item name before approving. The macOS dialog uses the login keychain password. Enter the vault PIN only in VaultLedger.

To change or remove a fallback PIN, open **Settings → Device unlock → Change** and confirm your identity. Keep the recovery key accessible before changing your enrolled fingerprints or face. Enrollment changes can invalidate the biometric key.

## Backups and recovery

Choose **Settings → Save backup** and enter a 4–12 digit backup PIN twice. The resulting `.vlvault` file is encrypted. Keep the recovery key separate and remember the PIN for each file. Changing your device PIN leaves existing backup PINs unchanged.

To restore on a fresh installation of VaultLedger with backup PIN support, choose **Restore a backup**. Enter the backup PIN, select how to unlock this device, then choose the backup file and its matching recovery key. For older backups made without a PIN, leave the backup PIN blank. The original Windows 1.1.0 installer predates backup PINs. Its backups can be restored on Mac, but that Windows build cannot open the new Mac backups. The SQLite file alone cannot transfer your device unlock.

For a readable copy of transactions, select **CSV import / export** in **All entries**. Anyone with the CSV can read it.

If biometric unlock stops working, the Keychain item is missing or you forget your PIN, choose **Use recovery key** on the lock screen. Open **Settings → Device unlock → Change**, select **Use recovery key** again and set up biometrics or a new PIN. Keep the recovery key after changing the unlock method.

Removing the app leaves the data folder and the Keychain item in place. Preserve both when reinstalling.
