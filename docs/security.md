# Security model

VaultLedger 2 is a local Windows ledger. It makes no Supabase authentication, database or synchronization requests. Website routes provide downloads and retired-link notices, with no indexing requested. Search-engine directives are not access controls.

## Vault encryption

Each new vault receives 96 bytes from the OS CSPRNG: an independent 32-byte AES record key and a 64-byte ML-KEM private seed. There are no embedded, account-derived or installation-wide shared secrets. An update retains existing vault keys. Migration preserves the original AES record key to keep existing encrypted records readable and adds a fresh ML-KEM seed.

The SQLite snapshot body uses the `VLPQ2` format: magic bytes, a 1568-byte ML-KEM-1024 encapsulation, then an authenticated AES-256-GCM message with a fresh 96-bit nonce. HKDF-SHA256 derives the AES key from the KEM shared secret, with the ciphertext hash as salt and a domain-separated vault/statement context. Owner IDs and format versions are bound through authenticated context. Every write encapsulates afresh. The RustCrypto `ml-kem` implementation supplies the standardized ML-KEM algorithm with secret zeroization enabled. This application and its composition have not been independently audited or FIPS validated.

Inner account, transaction, preference and audit records retain AES-256-GCM envelopes for migration and context separation. The entire saved snapshot, including those ciphertext records and their metadata, is protected by the post-quantum outer layer. SQLite sees a profile UUID, key fingerprint, device wrapper, revision and ciphertext length; filesystem sizes and modification times remain visible.

## Device unlock

Windows DPAPI binds the device wrapper to the current Windows account. PIN mode additionally encrypts the 96-byte material using Argon2id (64 MiB, three passes, one lane), a random salt and a DPAPI-protected random pepper. Failed PIN counts and cooldowns persist across restarts; ten failures disable PIN unlock until recovery. Windows Hello uses Windows' own consent verifier before unwrapping its DPAPI record. It is an OS verification gate, not a claim that the vault key is hardware sealed or that the application can withstand a compromised Windows account.

The ML-KEM seed stays in Rust and is zeroized on lock/drop. Only the AES record key enters the WebView while unlocked, as a non-extractable WebCrypto key after import. JavaScript strings and garbage-collected copies cannot be guaranteed erased immediately. Lock clears visible records and native key state; it does not defend against malware already reading the process.

Changing a PIN requires the existing PIN; changing from/to Hello also requires Windows verification as applicable. Recovery can reopen the vault and permits restoring the backup on another Windows account. The recovery key is intentionally portable secret material: protect it separately from backups.

## Backups and statements

`.vlvault` backups contain the encrypted snapshot and a public fingerprint. Recovery `.key` files contain the AES key and ML-KEM private seed. Statement `.vlshare` files use independent random ML-KEM keys and a separate `.vlkey`; they exclude account bank details. Holders of both files can read and redistribute the statement indefinitely. There is no remote expiration or revocation for saved files.

## Updates and retirement

The public app has no generic plaintext vault dump command. A user-confirmed transaction CSV export is readable and excludes bank details and keys. CSV imports are bounded, validated and previewed before an atomic save; exported text receives spreadsheet formula protection. The app opens its post-quantum SQLite database and does not create cloud-era caches or session/key files. Compatible earlier document formats are decoded into the current document structure without changing encrypted financial records, preferences or archive history. Nonempty pending-operation fields are rejected rather than silently discarded. Saving commits the upgraded document atomically.

The former cloud SDK, password wrapping, authentication, synchronization and SQL tooling have been removed. Retired cloud records and credentials can be removed after local migration and a verified encrypted backup. Removing current files does not rewrite Git history or erase provider-managed backup retention.

## Boundaries

This protects data at rest under stated key-management assumptions. It does not protect a compromised or unlocked computer, exposed recovery keys, screenshots, or copies already delivered to a recipient. The installer is unsigned. Public source code helps review; secrecy of algorithms is not a security boundary.

NIST's [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) standardizes ML-KEM. Its [post-quantum guidance](https://csrc.nist.gov/Projects/post-quantum-cryptography/faqs) is not a blanket law requiring every private app to replace symmetric encryption. Row-level security is database authorization and is not an encryption algorithm.
