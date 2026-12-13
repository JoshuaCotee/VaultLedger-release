use crate::{
    crypto, platform,
    post_quantum::{self, PostQuantumKey},
    storage::{CacheRead, DeviceRecord, now},
};
use base64::{Engine, engine::general_purpose::STANDARD};
use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::PathBuf;
use zeroize::Zeroizing;

#[derive(Clone, Serialize, Deserialize)]
pub struct Profile {
    pub owner: String,
    pub fingerprint: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub owner: Option<String>,
    pub method: Option<String>,
    pub exists: bool,
    #[cfg(target_os = "macos")]
    pub biometry: Option<&'static str>,
    #[cfg(target_os = "macos")]
    pub fallback_pin: bool,
}
pub enum Enrollment {
    Pin(String),
    #[cfg(windows)]
    Hello,
    #[cfg(target_os = "macos")]
    Biometric(platform::biometrics::BiometricKey, Option<String>),
}
#[cfg(target_os = "macos")]
pub struct PendingBiometrics {
    pin_record: Vec<u8>,
    material: Zeroizing<Vec<u8>>,
}
struct Unlocked {
    material: Zeroizing<Vec<u8>>,
    key: PostQuantumKey,
}
pub struct LocalVault {
    db: Connection,
    unlocked: Option<Unlocked>,
}
impl LocalVault {
    pub fn new(root: PathBuf) -> Result<Self, String> {
        let db = Connection::open(root.join("vaultledger-local.sqlite"))
            .map_err(|_| "Unable to open the local vault.")?;
        db.execute_batch("PRAGMA journal_mode=WAL;PRAGMA synchronous=FULL;PRAGMA secure_delete=ON;CREATE TABLE IF NOT EXISTS local_vault(id INTEGER PRIMARY KEY CHECK(id=1),profile TEXT NOT NULL,device BLOB NOT NULL,revision INTEGER NOT NULL,body BLOB NOT NULL);").map_err(|_|"Unable to prepare local storage.")?;
        Ok(Self { db, unlocked: None })
    }
    pub fn profile(&self) -> Result<Option<Profile>, String> {
        let mut query = self
            .db
            .prepare("SELECT profile FROM local_vault WHERE id=1")
            .map_err(|_| "Unable to read vault settings.")?;
        let mut rows = query
            .query([])
            .map_err(|_| "Unable to read vault settings.")?;
        rows.next()
            .map_err(|_| "Unable to read vault settings.".to_string())?
            .map(|row| {
                let json: String = row.get(0).map_err(|_| "Invalid vault settings.")?;
                serde_json::from_str(&json).map_err(|_| "Invalid vault settings.".into())
            })
            .transpose()
    }
    pub fn device_bytes(&self) -> Result<Vec<u8>, String> {
        self.db
            .query_row("SELECT device FROM local_vault WHERE id=1", [], |r| {
                r.get(0)
            })
            .map_err(|_| "Vault setup is incomplete.".into())
    }
    fn device(&self) -> Result<DeviceRecord, String> {
        let record = self.device_bytes()?;
        let bytes = record.as_slice();
        #[cfg(target_os = "macos")]
        let bytes = if platform::biometrics::is_biometric(bytes) {
            let (_, fallback) = platform::biometrics::parts(bytes)?;
            if fallback.is_empty() {
                return Err("Use biometric unlock or your recovery key.".into());
            }
            fallback
        } else {
            bytes
        };
        let plain = platform::unprotect(bytes)?;
        serde_json::from_slice(&plain).map_err(|_| "Device unlock is damaged.".into())
    }
    fn protect_record(record: &DeviceRecord) -> Result<Vec<u8>, String> {
        let bytes = Zeroizing::new(
            serde_json::to_vec(record).map_err(|_| "Unable to save device unlock.")?,
        );
        platform::protect(&bytes)
    }
    fn save_device(&self, protected: Vec<u8>) -> Result<(), String> {
        self.db
            .execute("UPDATE local_vault SET device=?1 WHERE id=1", [protected])
            .map_err(|_| "Unable to save device unlock.")?;
        Ok(())
    }
    fn save_pin_record(&self, device: &DeviceRecord) -> Result<(), String> {
        let pin = Self::protect_record(device)?;
        #[cfg(target_os = "macos")]
        {
            let bytes = self.device_bytes()?;
            if platform::biometrics::is_biometric(&bytes) {
                let (primary, _) = platform::biometrics::parts(&bytes)?;
                return self.save_device([primary, &pin].concat());
            }
        }
        self.save_device(pin)
    }
    #[cfg(target_os = "macos")]
    pub fn set_fallback(&self, pin: Option<String>) -> Result<(), String> {
        let bytes = self.device_bytes()?;
        let (primary, _) = platform::biometrics::parts(&bytes)?;
        let profile = self.profile()?.ok_or("Create a vault first.")?;
        let unlocked = self.unlocked.as_ref().ok_or("Unlock your vault first.")?;
        self.save_device(Self::with_fallback(
            primary.to_vec(),
            &profile.owner,
            &unlocked.material,
            pin,
        )?)
    }
    #[cfg(target_os = "macos")]
    fn with_fallback(
        mut primary: Vec<u8>,
        owner: &str,
        material: &[u8],
        pin: Option<String>,
    ) -> Result<Vec<u8>, String> {
        if let Some(pin) = pin {
            primary.extend(Self::wrap_device(owner, material, Enrollment::Pin(pin))?);
        }
        Ok(primary)
    }
    pub fn status(&self) -> Result<Status, String> {
        let profile = self.profile()?;
        #[cfg(target_os = "macos")]
        let mut fallback_pin = false;
        let method = if profile.is_none() {
            None
        } else {
            // Never request biometric or Keychain access just to show the lock screen.
            #[cfg(target_os = "macos")]
            let bytes = self.device_bytes()?;
            #[cfg(target_os = "macos")]
            let method = if platform::biometrics::is_biometric(&bytes) {
                // A damaged record must not hide the recovery-key option.
                fallback_pin =
                    platform::biometrics::parts(&bytes).is_ok_and(|(_, pin)| !pin.is_empty());
                "biometric".to_string()
            } else {
                "pin".to_string()
            };
            #[cfg(not(target_os = "macos"))]
            let method = self.device()?.method.clone();
            Some(method)
        };
        Ok(Status {
            exists: profile.is_some(),
            owner: profile.map(|p| p.owner),
            method,
            #[cfg(target_os = "macos")]
            biometry: platform::biometrics::name(),
            #[cfg(target_os = "macos")]
            fallback_pin,
        })
    }
    fn wrap_device(
        owner: &str,
        material: &[u8],
        enrollment: Enrollment,
    ) -> Result<Vec<u8>, String> {
        let salt = post_quantum::random::<16>()?;
        let pepper = post_quantum::random::<32>()?;
        let (method, secret) = match enrollment {
            #[cfg(target_os = "macos")]
            Enrollment::Biometric(key, pin) => {
                return Self::with_fallback(key.seal(material, owner)?, owner, material, pin);
            }
            #[cfg(windows)]
            Enrollment::Hello => ("hello", STANDARD.encode(material)),
            Enrollment::Pin(pin) => {
                let pin = Zeroizing::new(pin);
                let key = crypto::pin_key(&pin, pepper.as_ref(), salt.as_ref())?;
                (
                    "pin",
                    STANDARD.encode(crypto::seal(
                        key.as_ref(),
                        material,
                        format!("vaultledger/local-pin/{owner}").as_bytes(),
                    )?),
                )
            }
        };
        Self::protect_record(&DeviceRecord {
            owner: owner.into(),
            method: method.into(),
            secret,
            salt: STANDARD.encode(salt),
            pepper: STANDARD.encode(pepper),
            failed: 0,
            locked_until: 0,
        })
    }
    pub fn create(
        &mut self,
        owner: String,
        material: Zeroizing<Vec<u8>>,
        snapshot: Value,
        enrollment: Enrollment,
    ) -> Result<String, String> {
        if !crate::storage::valid_owner(&owner) {
            return Err("Invalid vault owner.".into());
        }
        if self.profile()?.is_some() {
            return Err("A vault already exists on this device.".into());
        }
        if material.len() != 96 {
            return Err("Invalid recovery key.").map_err(Into::into);
        }
        let key = PostQuantumKey::from_seed(&material[32..])?;
        let plain = Zeroizing::new(
            serde_json::to_vec(&snapshot).map_err(|_| "Unable to prepare the vault.")?,
        );
        let encrypted = key.seal(&plain, format!("vaultledger/local/v2/{owner}").as_bytes())?;
        let protected = Self::wrap_device(&owner, &material, enrollment)?;
        let profile = Profile {
            owner: owner.clone(),
            fingerprint: post_quantum::fingerprint(&material),
        };
        let transaction = self
            .db
            .transaction()
            .map_err(|_| "Local storage is busy.")?;
        transaction
            .execute(
                "INSERT INTO local_vault(id,profile,device,revision,body)VALUES(1,?1,?2,1,?3)",
                params![
                    serde_json::to_string(&profile)
                        .map_err(|_| "Unable to save vault settings.")?,
                    protected,
                    encrypted
                ],
            )
            .map_err(|_| "Unable to save the vault.")?;
        transaction
            .commit()
            .map_err(|_| "Unable to finish saving the vault.")?;
        let master = STANDARD.encode(&material[..32]);
        self.unlocked = Some(Unlocked { material, key });
        Ok(master)
    }
    fn stage(&mut self, material: Zeroizing<Vec<u8>>) -> Result<String, String> {
        let profile = self.profile()?.ok_or("Create a vault first.")?;
        if material.len() != 96 || post_quantum::fingerprint(&material) != profile.fingerprint {
            return Err("This recovery key does not match the vault.".into());
        }
        let key = PostQuantumKey::from_seed(&material[32..])?;
        let master = STANDARD.encode(&material[..32]);
        self.unlocked = Some(Unlocked { material, key });
        Ok(master)
    }
    pub fn unlock_pin(&mut self, pin: String) -> Result<String, String> {
        let material = self.verify_pin(pin)?;
        self.stage(material)
    }

    #[cfg(target_os = "macos")]
    pub fn begin_biometric_setup(&self, pin: String) -> Result<PendingBiometrics, String> {
        if self.unlocked.is_some() || platform::biometrics::is_biometric(&self.device_bytes()?) {
            return Err("Use Settings to change how you unlock this vault.".into());
        }
        let material = self.verify_pin(pin)?;
        Ok(PendingBiometrics {
            material,
            pin_record: self.device_bytes()?,
        })
    }

    #[cfg(target_os = "macos")]
    pub fn finish_biometric_setup(
        &mut self,
        pending: PendingBiometrics,
        key: platform::biometrics::BiometricKey,
    ) -> Result<String, String> {
        let profile = self.profile()?.ok_or("Create a vault first.")?;
        if self.unlocked.is_some()
            || pending.material.len() != 96
            || post_quantum::fingerprint(&pending.material) != profile.fingerprint
        {
            return Err("Vault changed. Try again.".into());
        }
        // Keep the original PIN wrapper as the fallback. Commit only after
        // macOS approval and only if the verified PIN record is still current.
        let mut combined = key.seal(&pending.material, &profile.owner)?;
        combined.extend_from_slice(&pending.pin_record);
        let updated = self
            .db
            .execute(
                "UPDATE local_vault SET device=?1 WHERE id=1 AND device=?2",
                params![combined, pending.pin_record],
            )
            .map_err(|_| "Unable to save biometric unlock.")?;
        if updated != 1 {
            return Err("Device unlock changed. Try again.".into());
        }
        self.stage(pending.material)
    }

    fn verify_pin(&self, pin: String) -> Result<Zeroizing<Vec<u8>>, String> {
        let mut device = self.device()?;
        if device.method != "pin" {
            return Err("Use Windows Hello.").map_err(Into::into);
        }
        if device.failed >= 10 {
            return Err("PIN disabled. Use your recovery key.").map_err(Into::into);
        }
        if device.locked_until > now() {
            return Err("Wait before trying your PIN again.").map_err(Into::into);
        }
        let pin = Zeroizing::new(pin);
        let pepper = Zeroizing::new(
            STANDARD
                .decode(&device.pepper)
                .map_err(|_| "Invalid device unlock.")?,
        );
        let salt = STANDARD
            .decode(&device.salt)
            .map_err(|_| "Invalid device unlock.")?;
        let key = crypto::pin_key(&pin, &pepper, &salt)?;
        match crypto::open(
            key.as_ref(),
            &STANDARD
                .decode(&device.secret)
                .map_err(|_| "Invalid device unlock.")?,
            format!("vaultledger/local-pin/{}", device.owner).as_bytes(),
        ) {
            Ok(material) => {
                // Avoid a second Keychain request on ordinary successful unlocks.
                if device.failed != 0 || device.locked_until != 0 {
                    device.failed = 0;
                    device.locked_until = 0;
                    self.save_pin_record(&device)?;
                }
                Ok(material)
            }
            Err(_) => {
                device.failed += 1;
                if device.failed >= 5 {
                    device.locked_until = now()
                        + 300000u64.saturating_mul(1u64 << device.failed.saturating_sub(5).min(5));
                }
                self.save_pin_record(&device)?;
                Err("Incorrect PIN.".into())
            }
        }
    }
    #[cfg(windows)]
    pub fn unlock_hello_after_verification(&mut self) -> Result<String, String> {
        let device = self.device()?;
        if device.method != "hello" {
            return Err("Use your vault PIN.").map_err(Into::into);
        }
        self.stage(Zeroizing::new(
            STANDARD
                .decode(&device.secret)
                .map_err(|_| "Invalid device unlock.")?,
        ))
    }
    pub fn unlock_recovery(&mut self, material: Zeroizing<Vec<u8>>) -> Result<String, String> {
        self.stage(material)
    }
    pub fn lock(&mut self) {
        self.unlocked = None;
    }
    pub fn read(&self) -> Result<CacheRead, String> {
        let unlocked = self.unlocked.as_ref().ok_or("Unlock your vault first.")?;
        let profile = self.profile()?.ok_or("Create a vault first.")?;
        let (revision, body): (i64, Vec<u8>) = self
            .db
            .query_row(
                "SELECT revision,body FROM local_vault WHERE id=1",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .map_err(|_| "Unable to read the vault.")?;
        let plain = unlocked.key.open(
            &body,
            format!("vaultledger/local/v2/{}", profile.owner).as_bytes(),
        )?;
        let payload = serde_json::from_slice(&plain).map_err(|_| "The vault is damaged.")?;
        Ok(CacheRead {
            revision: u64::try_from(revision).map_err(|_| "Invalid vault revision.")?,
            payload: Some(payload),
        })
    }
    pub fn write(&mut self, revision: u64, payload: Value) -> Result<u64, String> {
        let unlocked = self.unlocked.as_ref().ok_or("Unlock your vault first.")?;
        let profile = self.profile()?.ok_or("Create a vault first.")?;
        if payload["owner"] != profile.owner {
            return Err("Vault owner mismatch.").map_err(Into::into);
        }
        let plain =
            Zeroizing::new(serde_json::to_vec(&payload).map_err(|_| "Unable to save the vault.")?);
        if plain.len() > 128 * 1024 * 1024 {
            return Err("The vault exceeds the supported size.").map_err(Into::into);
        }
        let body = unlocked.key.seal(
            &plain,
            format!("vaultledger/local/v2/{}", profile.owner).as_bytes(),
        )?;
        let changed = self
            .db
            .execute(
                "UPDATE local_vault SET revision=revision+1,body=?1 WHERE id=1 AND revision=?2",
                params![
                    body,
                    i64::try_from(revision).map_err(|_| "Invalid vault revision.")?
                ],
            )
            .map_err(|_| "Unable to save the vault.")?;
        if changed != 1 {
            return Err("The vault changed. Reopen this page and try again.").map_err(Into::into);
        }
        Ok(revision + 1)
    }
    pub fn require_unlocked(&self) -> Result<(), String> {
        self.unlocked
            .as_ref()
            .map(|_| ())
            .ok_or_else(|| "Unlock your vault first.".into())
    }
    pub fn set_device(&self, enrollment: Enrollment) -> Result<(), String> {
        let profile = self.profile()?.ok_or("Create a vault first.")?;
        let unlocked = self.unlocked.as_ref().ok_or("Unlock your vault first.")?;
        self.save_device(Self::wrap_device(
            &profile.owner,
            &unlocked.material,
            enrollment,
        )?)
    }
    fn encrypted_body(&self) -> Result<Vec<u8>, String> {
        self.db
            .query_row("SELECT body FROM local_vault WHERE id=1", [], |r| r.get(0))
            .map_err(|_| "Unable to export the vault.".into())
    }
    pub fn encrypted_backup(&self, pin: &str) -> Result<Vec<u8>, String> {
        let unlocked = self.unlocked.as_ref().ok_or("Unlock your vault first.")?;
        crate::backup::seal(&self.encrypted_body()?, &unlocked.material, pin)
    }
}

#[cfg(all(test, any(windows, target_os = "macos")))]
mod tests {
    use super::*;
    #[cfg(target_os = "macos")]
    #[test]
    fn biometric_onboarding_needs_both_approvals_and_keeps_the_existing_pin() {
        let folder = tempfile::tempdir().unwrap();
        let mut vault = LocalVault::new(folder.path().into()).unwrap();
        let owner = uuid::Uuid::new_v4().to_string();
        vault
            .create(
                owner.clone(),
                Zeroizing::new(vec![7; 96]),
                serde_json::json!({"owner":owner}),
                Enrollment::Pin("0123".into()),
            )
            .unwrap();
        let original_body = vault.encrypted_body().unwrap();
        vault.lock();
        let original_pin = vault.device_bytes().unwrap();
        // A cancelled prompt drops the pending secret without opening the vault.
        drop(vault.begin_biometric_setup("0123".into()).unwrap());
        assert!(vault.read().is_err());
        assert_eq!(original_pin, vault.device_bytes().unwrap());
        let stale = vault.begin_biometric_setup("0123".into()).unwrap();
        assert!(vault.begin_biometric_setup("1111".into()).is_err());
        assert!(
            vault
                .finish_biometric_setup(stale, platform::biometrics::BiometricKey::fixture())
                .is_err()
        );
        assert_eq!(vault.device().unwrap().failed, 1);
        let pending = vault.begin_biometric_setup("0123".into()).unwrap();
        let verified = vault.device_bytes().unwrap();
        vault
            .finish_biometric_setup(pending, platform::biometrics::BiometricKey::fixture())
            .unwrap();
        assert_eq!(vault.encrypted_body().unwrap(), original_body);
        assert_eq!(
            platform::biometrics::parts(&vault.device_bytes().unwrap())
                .unwrap()
                .1,
            verified
        );
        assert!(vault.status().unwrap().fallback_pin);
        assert!(vault.read().is_ok());
        vault.lock();
        assert!(vault.begin_biometric_setup("0123".into()).is_err());
        vault.unlock_pin("0123".into()).unwrap();
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn pin_attempts_keep_the_biometric_record_intact() {
        let folder = tempfile::tempdir().unwrap();
        let mut vault = LocalVault::new(folder.path().into()).unwrap();
        let owner = uuid::Uuid::new_v4().to_string();
        vault
            .create(
                owner.clone(),
                Zeroizing::new(vec![4; 96]),
                serde_json::json!({"owner":owner}),
                Enrollment::Pin("8888".into()),
            )
            .unwrap();
        let primary = [b"VLBI1".as_slice(), &66u32.to_be_bytes(), &[7; 66 + 128]].concat();
        vault.save_device(primary.clone()).unwrap();
        assert!(!vault.status().unwrap().fallback_pin);
        vault.set_fallback(Some("0123".into())).unwrap();
        drop(vault);
        let mut vault = LocalVault::new(folder.path().into()).unwrap();
        assert!(vault.status().unwrap().fallback_pin);
        assert!(vault.unlock_pin("0124".into()).is_err());
        assert_eq!(vault.device().unwrap().failed, 1);
        vault.unlock_pin("0123".into()).unwrap();
        assert_eq!(vault.device().unwrap().failed, 0);
        assert_eq!(vault.status().unwrap().method.as_deref(), Some("biometric"));
        vault.set_fallback(None).unwrap();
        assert_eq!(vault.device_bytes().unwrap(), primary);
        vault.lock();
        assert!(vault.unlock_pin("0123".into()).is_err());
    }
    #[test]
    fn pin_cooldown_survives_restart_and_recovery_can_reset_it() {
        let folder = tempfile::tempdir().unwrap();
        let material = post_quantum::random::<96>().unwrap();
        let owner = uuid::Uuid::new_v4().to_string();
        let mut vault = LocalVault::new(folder.path().into()).unwrap();
        vault
            .create(
                owner.clone(),
                Zeroizing::new(material.to_vec()),
                serde_json::json!({"owner":owner}),
                Enrollment::Pin("654321".into()),
            )
            .unwrap();
        vault.lock();
        for _ in 0..5 {
            assert!(vault.unlock_pin("123456".into()).is_err());
        }
        assert_eq!(vault.device().unwrap().failed, 5);
        assert!(vault.device().unwrap().locked_until > now());
        drop(vault);
        let mut vault = LocalVault::new(folder.path().into()).unwrap();
        assert!(vault.unlock_pin("654321".into()).is_err());
        vault
            .unlock_recovery(Zeroizing::new(material.to_vec()))
            .unwrap();
        vault.set_device(Enrollment::Pin("987654".into())).unwrap();
        vault.lock();
        vault.unlock_pin("987654".into()).unwrap();
        assert!(vault.read().is_ok());
    }
    #[test]
    fn backup_restores_on_another_folder_with_its_original_key() {
        let first = tempfile::tempdir().unwrap();
        let second = tempfile::tempdir().unwrap();
        let material = post_quantum::random::<96>().unwrap();
        let owner = uuid::Uuid::new_v4().to_string();
        let mut vault = LocalVault::new(first.path().into()).unwrap();
        vault
            .create(
                owner.clone(),
                Zeroizing::new(material.to_vec()),
                serde_json::json!({"owner":owner,"records":[1,2,3]}),
                Enrollment::Pin("654321".into()),
            )
            .unwrap();
        let backup = vault.encrypted_backup("0123").unwrap();
        vault.lock();
        assert!(vault.encrypted_backup("0123").is_err());
        let snapshot =
            crate::backup::restore(&backup, &owner, material.as_ref(), Some("0123")).unwrap();
        let mut restored = LocalVault::new(second.path().into()).unwrap();
        restored
            .create(
                owner.clone(),
                Zeroizing::new(material.to_vec()),
                snapshot,
                Enrollment::Pin("987654".into()),
            )
            .unwrap();
        assert_eq!(
            restored.read().unwrap().payload.unwrap()["records"],
            serde_json::json!([1, 2, 3])
        );
        restored.lock();
        assert!(restored.unlock_pin("654321".into()).is_err());
        restored.unlock_pin("987654".into()).unwrap();
        assert!(
            restored
                .create(
                    owner,
                    Zeroizing::new(material.to_vec()),
                    serde_json::json!({}),
                    Enrollment::Pin("123456".into())
                )
                .is_err()
        );
    }
    #[test]
    fn local_vault_is_post_quantum_encrypted_and_survives_restart() {
        let folder = tempfile::tempdir().unwrap();
        let material = post_quantum::random::<96>().unwrap();
        let owner = uuid::Uuid::new_v4().to_string();
        let mut vault = LocalVault::new(folder.path().into()).unwrap();
        vault
            .create(
                owner.clone(),
                Zeroizing::new(material.to_vec()),
                serde_json::json!({"owner":owner,"secret":"private-finance-123"}),
                Enrollment::Pin("654321".into()),
            )
            .unwrap();
        assert_eq!(vault.read().unwrap().revision, 1);
        assert!(vault.write(0, serde_json::json!({"owner":owner})).is_err());
        let body = vault.encrypted_body().unwrap();
        assert!(body.starts_with(b"VLPQ2"));
        drop(vault);
        let mut vault = LocalVault::new(folder.path().into()).unwrap();
        assert!(vault.read().is_err());
        assert!(vault.unlock_pin("123456".into()).is_err());
        vault.unlock_pin("654321".into()).unwrap();
        assert_eq!(
            vault.read().unwrap().payload.unwrap()["secret"],
            "private-finance-123"
        );
        vault.lock();
        assert!(vault.read().is_err());
        vault
            .unlock_recovery(Zeroizing::new(material.to_vec()))
            .unwrap();
        for entry in std::fs::read_dir(folder.path()).unwrap() {
            let bytes = std::fs::read(entry.unwrap().path()).unwrap();
            assert!(!String::from_utf8_lossy(&bytes).contains("private-finance-123"));
        }
    }
}
