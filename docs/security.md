# Security model

VaultLedger is a local ledger for Windows and macOS. It requires no online account and makes no cloud authentication, database or synchronization requests. The optional website provides downloads, with no indexing requested. Search-engine directives are not access controls.

## Vault encryption

Each new vault receives 96 bytes from the OS CSPRNG: an independent 32-byte AES record key and a 64-byte ML-KEM private seed. There are no embedded, account-derived or installation-wide shared secrets. An update retains existing vault keys.

The SQLite snapshot body uses the `VLPQ2` format: magic bytes, a 1568-byte ML-KEM-1024 encapsulation, then an authenticated AES-256-GCM message with a fresh 96-bit nonce. HKDF-SHA256 derives the AES key from the KEM shared secret, with the ciphertext hash as salt and a domain-separated vault/statement context. Owner IDs and format versions are bound through authenticated context. Every write encapsulates afresh. The RustCrypto `ml-kem` implementation supplies the standardized ML-KEM algorithm with secret zeroization enabled. This application and its composition have not been independently audited or FIPS validated.

Inner account, transaction, preference and audit records use AES-256-GCM envelopes for context separation. The entire saved snapshot, including those ciphertext records and their metadata, is protected by the post-quantum outer layer. SQLite sees a profile UUID, key fingerprint, device wrapper, revision and ciphertext length; filesystem sizes and modification times remain visible.

## Device unlock

Windows DPAPI binds the device wrapper to the current Windows account. Windows Hello uses the system consent verifier before unlocking the vault.

On macOS, biometric setup creates a Secure Enclave P-256 key with the [current biometric enrollment](https://developer.apple.com/documentation/security/secaccesscontrolcreateflags/biometrycurrentset) access policy. The private key operation requires system approval. A fresh authentication context is used for each request. VaultLedger stores the opaque key reference, a one-use peer's public key and an AES-256-GCM encrypted copy of the 96-byte vault material. P-256 key agreement and HKDF-SHA256 derive the wrapping key. The vault owner is authenticated as associated data. The app receives no fingerprint or face data. This device wrapper uses classical key agreement, separate from the ML-KEM snapshot format.

A failed biometric check leaves the vault locked. An optional fallback PIN adds an independent, Keychain-protected wrapper for the same vault material. Either method can unlock the device. Updating the PIN failure count preserves the biometric wrapper. Without a fallback, lost biometric access requires the recovery key.

For PIN unlock on macOS, VaultLedger generates a random 32-byte key and stores it in the user's default Keychain under service `app.vaultledger.public` and account `device-key-v1`. AES-256-GCM protects the device record with this key. Opening an existing vault never creates a replacement key. The recovery key can authorize a new PIN if the Keychain item is lost.

On both platforms, a 4–12 digit PIN protects the device wrapper. PIN mode encrypts the 96-byte vault material with AES-256-GCM. Argon2id derives the key from the PIN, a random salt and a random pepper using 64 MiB, three passes and one lane. The device wrapper protects the pepper. Failed PIN counts and cooldowns persist across restarts. Ten failures disable PIN unlock. A user can reset the PIN after recovery or biometric verification.

The ML-KEM seed stays in Rust and is zeroized on lock/drop. Only the AES record key enters the WebView while unlocked, as a non-extractable WebCrypto key after import. JavaScript strings and garbage-collected copies cannot be guaranteed erased immediately. Lock clears visible records and native key state; it does not defend against malware already reading the process.

Changing device unlock requires authentication with an existing method or the recovery key. Switching to Windows Hello also requires Windows verification.

## Backups and statements

New `.vlvault` backups contain a `VLBK3` header, a fresh 16-byte salt and an AES-256-GCM envelope over the entire `VLPQ2` snapshot. The header is authenticated as associated data. No public owner ID or fingerprint is needed. Argon2id uses the 4–12 digit backup PIN and all 96 bytes of the vault's recovery material, with the same parameters as device PIN mode. Restoration authenticates both layers and verifies the snapshot owner before creating a vault. The file reveals its format and approximate size.

Keep the recovery `.key` file private. It contains the AES key and ML-KEM private seed. The encrypted backup alone cannot verify PIN guesses. Someone with both files can try PINs offline, so prefer a longer PIN. The backup PIN is independent of device unlock and cannot be reset on a saved file. If forgotten, create another backup from an unlocked vault. Earlier version 2 backups still restore with their original recovery key and expose an owner ID and fingerprint. Updating the app leaves these older files unchanged.

Encryption restricts access to holders of the necessary secrets. A compatible implementation with those secrets can also decrypt a file.

Statement `.vlshare` files use independent random ML-KEM keys and a separate `.vlkey`; they exclude account bank details. Holders of both files can read and redistribute the statement indefinitely. There is no remote expiration or revocation for saved files.

## CSV and compatibility

The app has no generic plaintext vault dump command. A user-confirmed transaction CSV export is readable and excludes bank details and keys. CSV imports are bounded, validated and previewed before an atomic save; exported text receives spreadsheet formula protection. The app opens its post-quantum SQLite database and does not create cloud-era caches or session/key files. Compatible earlier document formats are decoded into the current document structure without changing encrypted financial records, preferences or archive history. Nonempty pending-operation fields are rejected rather than silently discarded. Saving commits the upgraded document atomically.

New installations start with an empty vault. The application does not search other applications' data folders or automatically import records.

## Boundaries

This protects data at rest under stated key-management assumptions. It does not protect a compromised or unlocked computer, exposed recovery keys, screenshots, or copies already delivered to a recipient. The Windows installer is unsigned. Local Mac builds use ad hoc signing by default and lack Apple notarization.

NIST's [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) standardizes ML-KEM. Its [post-quantum guidance](https://csrc.nist.gov/Projects/post-quantum-cryptography/faqs) is not a blanket law requiring every private app to replace symmetric encryption. Row-level security is database authorization and is not an encryption algorithm.
