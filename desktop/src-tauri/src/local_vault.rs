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
    fn device(&self) -> Result<DeviceRecord, String> {
        let bytes: Vec<u8> = self
            .db
            .query_row("SELECT device FROM local_vault WHERE id=1", [], |r| {
                r.get(0)
            })
            .map_err(|_| "Vault setup is incomplete.")?;
        let plain = platform::unprotect(&bytes)?;
        serde_json::from_slice(&plain).map_err(|_| "Device unlock is damaged.".into())
    }
    fn save_device(&self, record: &DeviceRecord) -> Result<(), String> {
        let bytes = Zeroizing::new(
            serde_json::to_vec(record).map_err(|_| "Unable to save device unlock.")?,
        );
        self.db
            .execute(
                "UPDATE local_vault SET device=?1 WHERE id=1",
                [platform::protect(&bytes)?],
            )
            .map_err(|_| "Unable to save device unlock.")?;
        Ok(())
    }
    pub fn status(&self) -> Result<Status, String> {
        let profile = self.profile()?;
        Ok(Status {
            exists: profile.is_some(),
            owner: profile.as_ref().map(|p| p.owner.clone()),
            method: if profile.is_some() {
                Some(self.device()?.method.clone())
            } else {
                None
            },
        })
    }
    fn device_record(
        owner: &str,
        material: &[u8],
        pin: Option<String>,
    ) -> Result<DeviceRecord, String> {
        let salt = post_quantum::random::<16>()?;
        let pepper = post_quantum::random::<32>()?;
        let (method, secret) = if let Some(pin) = pin {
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
        } else {
            ("hello", STANDARD.encode(material))
        };
        Ok(DeviceRecord {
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
        pin: Option<String>,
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
        let device = Self::device_record(&owner, &material, pin)?;
        let protected = platform::protect(&Zeroizing::new(
            serde_json::to_vec(&device).map_err(|_| "Unable to prepare device unlock.")?,
        ))?;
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
                device.failed = 0;
                device.locked_until = 0;
                self.save_device(&device)?;
                self.stage(material)
            }
            Err(_) => {
                device.failed += 1;
                if device.failed >= 5 {
                    device.locked_until = now()
                        + 300000u64.saturating_mul(1u64 << device.failed.saturating_sub(5).min(5));
                }
                self.save_device(&device)?;
                Err("Incorrect PIN.".into())
            }
        }
    }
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
    pub fn set_device(&self, pin: Option<String>) -> Result<(), String> {
        let profile = self.profile()?.ok_or("Create a vault first.")?;
        let unlocked = self.unlocked.as_ref().ok_or("Unlock your vault first.")?;
        self.save_device(&Self::device_record(
            &profile.owner,
            &unlocked.material,
            pin,
        )?)
    }
    pub fn encrypted_backup(&self) -> Result<Value, String> {
        self.require_unlocked()?;
        let profile = self.profile()?.ok_or("Create a vault first.")?;
        let body: Vec<u8> = self
            .db
            .query_row("SELECT body FROM local_vault WHERE id=1", [], |r| r.get(0))
            .map_err(|_| "Unable to export the vault.")?;
        Ok(
            serde_json::json!({"format":"vaultledger-local-backup","version":2,"owner":profile.owner,"fingerprint":profile.fingerprint,"encrypted":STANDARD.encode(body)}),
        )
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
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
                Some("654321".into()),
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
        vault.set_device(Some("987654".into())).unwrap();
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
                Some("654321".into()),
            )
            .unwrap();
        let backup = vault.encrypted_backup().unwrap();
        let encrypted = STANDARD
            .decode(backup["encrypted"].as_str().unwrap())
            .unwrap();
        let key = PostQuantumKey::from_seed(&material[32..]).unwrap();
        let plain = key
            .open(
                &encrypted,
                format!("vaultledger/local/v2/{owner}").as_bytes(),
            )
            .unwrap();
        let mut restored = LocalVault::new(second.path().into()).unwrap();
        restored
            .create(
                owner.clone(),
                Zeroizing::new(material.to_vec()),
                serde_json::from_slice(&plain).unwrap(),
                Some("987654".into()),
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
                    None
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
                Some("654321".into()),
            )
            .unwrap();
        assert_eq!(vault.read().unwrap().revision, 1);
        assert!(vault.write(0, serde_json::json!({"owner":owner})).is_err());
        let backup = vault.encrypted_backup().unwrap();
        let body = STANDARD
            .decode(backup["encrypted"].as_str().unwrap())
            .unwrap();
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
