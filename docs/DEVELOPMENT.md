# Build and development

Requires Windows 10/11 x64, Node.js 22, Rust's MSVC toolchain, Visual Studio C++ build tools and WebView2. No cloud account or environment variables are needed for the local application.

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

The UI test uses a separate disposable entry, mocked native storage and real frontend encryption/forms; it never reaches an owner's vault. Native tests exercise actual post-quantum encryption, DPAPI, PIN derivation, persistence, tamper rejection and portable backup restore. Browser cryptography mocks do not substitute for those native checks.

The desktop title bar provides window controls and dragging within the app. UI checks cover first-launch and Windows Hello overflow at desktop and narrow window sizes. Installer acceptance also checks folder selection/cancel, update retry, visible progress, installed version and launch.

## Layout

- `desktop/src/main.tsx`: local app composition and navigation.
- `desktop/src-tauri/src/local_vault.rs`: encrypted SQLite snapshots, device key wrapping and atomic writes.
- `post_quantum.rs`: ML-KEM/HKDF/AES envelope; `local_commands.rs`: bounded native file/verification commands.
- `src/lib/local`: local document validation and record repository.
- `src/lib/ledger`: schemas, exact amounts, calculator, batch validation, currencies and account providers.
- `src/components`: reusable controls and feature views.
- `src/app`: minimal download website and retired cloud routes.

The application has no cloud database dependencies, environment credentials or server account setup. The document decoder accepts version 2.0 local snapshots and upgrades their structure in memory while preserving encrypted records and archive history. New writes use document version 2, inside the same post-quantum encryption envelope.

Never distribute device storage, recovery keys or QA artifacts. Repository visibility is not changed by the build.

The Windows identifier is `app.vaultledger.public`; the displayed application name is VaultLedger. Release builds remap local source paths so developer home folders are not embedded in distributed binaries.
