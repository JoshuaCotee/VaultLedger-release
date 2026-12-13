use crate::{
    crypto,
    post_quantum::{self, PostQuantumKey},
};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::Value;
use zeroize::Zeroizing;

const MAGIC: &[u8] = b"VLBK3";
const INVALID: &str = "Invalid VaultLedger backup.";

// Only the format, salt and cipher framing are public. The recovery secret
// participates in the KDF so a stolen file alone cannot verify a PIN guess.
pub fn seal(body: &[u8], material: &[u8], pin: &str) -> Result<Vec<u8>, String> {
    if material.len() != 96 {
        return Err("Invalid recovery key.".into());
    }
    let salt = post_quantum::random::<16>()?;
    let key = crypto::pin_key(pin, material, salt.as_ref())?;
    let encrypted = crypto::seal(key.as_ref(), body, MAGIC)?;
    Ok([MAGIC, salt.as_ref(), &encrypted].concat())
}

pub fn restore(
    bytes: &[u8],
    owner: &str,
    material: &[u8],
    pin: Option<&str>,
) -> Result<Value, String> {
    if material.len() != 96 {
        return Err("Invalid recovery key.".into());
    }
    let body = if let Some(payload) = bytes.strip_prefix(MAGIC) {
        let pin = pin
            .filter(|s| !s.is_empty())
            .ok_or("Enter this file’s backup PIN.")?;
        let (salt, encrypted) = payload.split_first_chunk::<16>().ok_or(INVALID)?;
        let key = crypto::pin_key(pin, material, salt)?;
        crypto::open(key.as_ref(), encrypted, MAGIC)
            .map_err(|_| "Check the backup PIN and recovery key. The file may also be damaged.")?
    } else {
        // Version 2 predates backup PINs. Never accept a plaintext snapshot.
        let legacy: Value = serde_json::from_slice(bytes).map_err(|_| INVALID)?;
        if legacy["format"] != "vaultledger-local-backup" || legacy["version"] != 2 {
            return Err("Unsupported backup.".into());
        }
        if legacy["owner"] != owner || legacy["fingerprint"] != post_quantum::fingerprint(material)
        {
            return Err("Backup and recovery key do not match.".into());
        }
        Zeroizing::new(
            STANDARD
                .decode(legacy["encrypted"].as_str().ok_or(INVALID)?)
                .map_err(|_| INVALID)?,
        )
    };
    let key = PostQuantumKey::from_seed(&material[32..])?;
    let plain = key.open(&body, format!("vaultledger/local/v2/{owner}").as_bytes())?;
    let snapshot: Value = serde_json::from_slice(&plain).map_err(|_| INVALID)?;
    if snapshot["owner"] != owner {
        return Err("Backup owner mismatch.".into());
    }
    Ok(snapshot)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn backups_require_both_secrets_and_hide_metadata() {
        let material = [6; 96];
        let owner = "private-vault-owner";
        let snapshot = json!({"owner":owner,"records":["sensitive salary"]});
        let key = PostQuantumKey::from_seed(&material[32..]).unwrap();
        let body = key
            .seal(
                &serde_json::to_vec(&snapshot).unwrap(),
                format!("vaultledger/local/v2/{owner}").as_bytes(),
            )
            .unwrap();
        let mut encrypted = seal(&body, &material, "0012").unwrap();
        assert_ne!(encrypted, seal(&body, &material, "0012").unwrap());
        assert!(seal(&body, &material, "123").is_err());
        for value in [
            owner,
            "sensitive salary",
            &post_quantum::fingerprint(&material),
        ] {
            assert!(!String::from_utf8_lossy(&encrypted).contains(value));
        }
        let pin = Some("0012");
        assert_eq!(
            restore(&encrypted, owner, &material, pin).unwrap(),
            snapshot
        );
        assert!(restore(&encrypted, owner, &material, None).is_err());
        assert!(restore(&encrypted, owner, &material, Some("0011")).is_err());
        let mut wrong_key = material;
        wrong_key[0] ^= 1;
        assert!(restore(&encrypted, owner, &wrong_key, pin).is_err());
        assert!(restore(&encrypted[..12], owner, &material, pin).is_err());
        *encrypted.last_mut().unwrap() ^= 1;
        assert!(restore(&encrypted, owner, &material, pin).is_err());
        let legacy = json!({"format":"vaultledger-local-backup","version":2,"owner":owner,
            "fingerprint":post_quantum::fingerprint(&material),"encrypted":STANDARD.encode(&body)});
        let legacy = serde_json::to_vec(&legacy).unwrap();
        assert_eq!(restore(&legacy, owner, &material, None).unwrap(), snapshot);
        assert!(restore(&legacy, owner, &wrong_key, None).is_err());
        assert!(
            restore(
                &serde_json::to_vec(&snapshot).unwrap(),
                owner,
                &material,
                None
            )
            .is_err()
        );
    }
}
