# Build and development

Both platforms use Node.js 22 and stable Rust. No cloud account or environment variables are needed for the local application.

## macOS

Follow the [Mac guide](macos.md) to install the build tools and generate the universal DMG. Use `npm run desktop:dev` for a native development window. Run `npx playwright-core install webkit` before the desktop UI test. The Rust build script compiles the Swift Secure Enclave bridge for each target using the macOS SDK. PIN mode uses Keychain. The tests create unique temporary Keychain items and remove them at teardown.

The WebKit fixture checks sensor availability, opt-in from an existing PIN, automatic prompts on launch and return, cancellation, manual locking, recovery, per-field PIN visibility, fallback PIN changes and encrypted backup forms. On a Mac with enrolled biometrics the native suite also checks that the Secure Enclave rejects a silent key operation. To check successful biometric approval manually, use a disposable vault, approve setup, save the recovery key and restart the app. Cancel once, confirm the vault stays locked, then approve and verify the records.

## Windows

Requires Windows 10/11 x64, Rust's MSVC toolchain, Visual Studio C++ build tools and WebView2.

```powershell
npm ci
npm run desktop:dev
npm run desktop:build
```

The branded installer and checksum are generated in `artifacts/`. A small WPF shell uses Windows' built-in .NET Framework, verifies its embedded NSIS payload, and runs it silently after the user chooses an installation folder. It needs no WebView2 to show setup. The underlying NSIS package remains in `desktop/src-tauri/target/release/bundle/nsis/`; distribute the branded `artifacts/VaultLedger-Windows-x64-Setup.exe`.

`installer/` contains the interface, folder picker and installation engine. `--verify` checks the embedded payload and interface without installing; `--silent` updates the default or previously registered installation without a window. Running the app during an update is rejected. Progress is animated while installation runs, and completion appears only after the installed version is verified.

For manual acceptance checks, `--trace <new-file.tsv>` records setup actions, animation samples and completion locally. It is off by default, refuses to overwrite existing files, and records no vault contents or installation paths.

All frontend scripts, fonts, icons and styles are local build assets. Production CSP permits only local resources and Tauri IPC; external donation/download navigation uses a restricted OS opener.

## Checks

```powershell
npm run check:public
npm run lint
npm run typecheck
npm test
npm run test:desktop-ui
cargo test --locked --manifest-path desktop/src-tauri/Cargo.toml --lib
npm run build
```

The UI test uses a disposable entry, mocked native storage and real frontend encryption and forms. It never reaches an owner's vault. Native tests exercise post-quantum encryption, Windows DPAPI or macOS Keychain protection, PIN derivation, persistence, tamper rejection and portable backup restore.

Windows uses a custom title bar for dragging and window controls. UI checks cover first launch and unlock at desktop and narrow window sizes in Edge on Windows and WebKit on macOS. Windows installer acceptance also checks folder selection, cancellation, update retry, visible progress, installed version and launch.

## Layout

- `desktop/src/main.tsx`: local app composition and navigation.
- `desktop/src-tauri/src/local_vault.rs`: encrypted SQLite snapshots, device key wrapping and atomic writes.
- `post_quantum.rs` implements the ML-KEM/HKDF/AES envelope.
- `backup.rs` encrypts new backups and restores both PIN-protected and legacy files.
- `local_commands.rs` handles bounded file reads and verification.
- `src/lib/local`: local document validation and record repository.
- `src/lib/ledger`: schemas, exact amounts, calculator, batch validation, currencies and account providers.
- `src/components`: reusable controls and feature views.
- `src/app`: minimal download website and retired cloud routes.

The application has no cloud database dependencies, environment credentials or server account setup. The document decoder accepts version 2.0 local snapshots and upgrades their structure in memory while preserving encrypted records and archive history. New writes use document version 2, inside the same post-quantum encryption envelope.

Never distribute device storage, recovery keys or QA artifacts. Repository visibility is not changed by the build.

The application identifier is `app.vaultledger.public` and the displayed name is VaultLedger. Release builds remap local source paths so developer home folders are not embedded in distributed binaries.
