<div align="center">

<img src="desktop/src-tauri/icons/128x128@2x.png" width="96" alt="VaultLedger icon">

# VaultLedger

**A private money ledger for Windows and macOS. Your records stay on your computer.**

[![Latest release](https://img.shields.io/github/v/release/JoshuaCotee/VaultLedger-release?label=latest&color=d4f75b&labelColor=1a1a1a)](https://github.com/JoshuaCotee/VaultLedger-release/releases/latest)
![Windows 10/11, 64-bit](https://img.shields.io/badge/Windows-10%20%7C%2011%20·%2064--bit-1a1a1a)
![macOS 13 or later, Universal](https://img.shields.io/badge/macOS-13%2B%20·%20Universal-1a1a1a)
![Post-quantum encrypted](https://img.shields.io/badge/encryption-post--quantum-1a1a1a)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-1a1a1a)](LICENSE)

### [⬇ Download for Windows](https://github.com/JoshuaCotee/VaultLedger-release/releases/latest/download/VaultLedger-Windows-x64-Setup.exe) · [⬇ Download for macOS](https://github.com/JoshuaCotee/VaultLedger-release/releases/download/v1.1.0/VaultLedger-macOS-Universal.dmg)

</div>

![VaultLedger overview](docs/screenshots/overview.webp)

## Why VaultLedger

- **Safe even from future quantum computers.** Everything you save is locked with post-quantum encryption.
- **Stays on your computer.** No sign-up, no cloud, no subscription. It works fully offline.
- **Keep track of other people's money.** Mark accounts and entries as yours, a sister's or a friend's, give each person a colour, and see who owes whom.
- **Quick, spreadsheet-style entries.** Add many entries at once, or paste rows straight from a spreadsheet. CSV import and export are included.
- **Clear words.** Credit and Debit, plus To be received and To be paid for money that hasn't moved yet.
- **Unlock with Touch ID on Mac or Windows Hello on Windows.** Mac users can add an optional fallback PIN. A standalone vault PIN is available on both platforms.

## Screenshots

<table>
  <tr>
    <td><img src="docs/screenshots/new-entries.webp" alt="Adding several entries at once"><br><sub>Add several entries at once</sub></td>
    <td><img src="docs/screenshots/all-entries.webp" alt="All entries, coloured by person"><br><sub>All entries, coloured by person</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/person-view.webp" alt="One person's money"><br><sub>See one person's money on its own</sub></td>
    <td><img src="docs/screenshots/setup-people.webp" alt="Setup: people and colours"><br><sub>Short setup with people and colours</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/unlock.webp" alt="Lock screen"><br><sub>PIN or Windows Hello</sub></td>
    <td><img src="docs/screenshots/settings.webp" alt="Settings with people and colours"><br><sub>Recolour people any time in Settings</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/overview-light.webp" alt="Light theme"><br><sub>Light theme</sub></td>
  </tr>
</table>

## Install

On **macOS 13 or later**, open `VaultLedger-macOS-Universal.dmg` and drag VaultLedger into Applications. The image supports Apple silicon and Intel. This build uses an ad hoc signature and lacks Apple notarization, so macOS may block it. See the [Mac guide](docs/macos.md) for verification and recovery instructions.

On **Windows 10/11 x64**, [download the installer](https://github.com/JoshuaCotee/VaultLedger-release/releases/latest/download/VaultLedger-Windows-x64-Setup.exe) and run it. The installer is unsigned, so Windows may ask you to confirm. A checksum is on the [release page](https://github.com/JoshuaCotee/VaultLedger-release/releases/latest).

Choose a folder or drive for your data, set up device unlock and save the recovery key somewhere safe. Then add yourself, the people whose money you keep and your accounts.

## Backups and sharing

- Choose **Settings → Save backup** and store the recovery key separately. The Mac release also requires a 4–12 digit backup PIN. The original Windows 1.1.0 installer can’t restore the new PIN-protected format.
- **CSV import / export** makes a readable copy of transactions. Treat that file as private.
- **Share files** saves an encrypted statement for one account and date range, plus a separate key to send another way.
- More in the [Windows guide](docs/windows.md), [Mac guide](docs/macos.md) and [CSV guide](docs/CSV.md).

## Security

Each saved vault, backup and shared file is encrypted with **ML-KEM-1024** (NIST FIPS 203) together with **AES-256-GCM**. VaultLedger generates keys on your computer. It hasn't had an independent audit and can't protect an unlocked computer running malware. See [security details](docs/security.md).

## Build from source

Use Node.js 22 and stable Rust. On macOS, install the Xcode Command Line Tools and [both Rust targets](docs/macos.md). On Windows, use Rust MSVC with the Visual Studio C++ build tools and WebView2.

```powershell
npm ci
npm run desktop:dev     # run the app
npm run desktop:build   # build the installer into artifacts/
```

See [build documentation](docs/DEVELOPMENT.md) for checks and project layout.

## License

GPL-3.0. You can use, change and share it; changed versions must stay open under the same license. Copyright © 2026 Joshua Cote. See [LICENSE](LICENSE).

## Support

If VaultLedger helps you, you can [buy me a coffee](https://cash.app/$payJoshuaC) (Cash App), or send LTC `Lc8tHBWm9iTCLBECWnKKsEDzZv4TwQ5F2x` or BTC `1jAQNepKYCXLbG8j9QRutMvbSpvwJiH2K`.

Made by [Joshua Cote](https://joshuacote.net).
