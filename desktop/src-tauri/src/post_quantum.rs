use crate::crypto;
use hkdf::Hkdf;
use ml_kem::{
    Seed,
    kem::{Decapsulate, Encapsulate},
    ml_kem_1024::{Ciphertext, DecapsulationKey},
};
use sha2::{Digest, Sha256};
use zeroize::Zeroizing;

const MAGIC: &[u8] = b"VLPQ2";
const KEM_LENGTH: usize = 1568;
pub struct PostQuantumKey(DecapsulationKey);
impl PostQuantumKey {
    pub fn from_seed(seed: &[u8]) -> Result<Self, String> {
        Ok(Self(DecapsulationKey::from_seed(
            Seed::try_from(seed).map_err(|_| "Invalid recovery key.")?,
        )))
    }
    pub fn seal(&self, plain: &[u8], context: &[u8]) -> Result<Vec<u8>, String> {
        let (ciphertext, shared) = self.0.encapsulation_key().encapsulate();
        let shared = Zeroizing::new(shared.to_vec());
        let key = derive(&shared, &ciphertext, context)?;
        let body = crypto::seal(key.as_ref(), plain, context)?;
        let mut result = MAGIC.to_vec();
        result.extend_from_slice(&ciphertext);
        result.extend(body);
        Ok(result)
    }
    pub fn open(&self, encrypted: &[u8], context: &[u8]) -> Result<Zeroizing<Vec<u8>>, String> {
        if encrypted.len() < MAGIC.len() + KEM_LENGTH + 32 || !encrypted.starts_with(MAGIC) {
            return Err("Unsupported encrypted vault format.".into());
        }
        let bytes = &encrypted[MAGIC.len()..MAGIC.len() + KEM_LENGTH];
        let ciphertext = Ciphertext::try_from(bytes).map_err(|_| "Invalid encrypted key.")?;
        let shared = Zeroizing::new(self.0.decapsulate(&ciphertext).to_vec());
        let key = derive(&shared, bytes, context)?;
        crypto::open(
            key.as_ref(),
            &encrypted[MAGIC.len() + KEM_LENGTH..],
            context,
        )
    }
}
fn derive(shared: &[u8], ciphertext: &[u8], context: &[u8]) -> Result<Zeroizing<[u8; 32]>, String> {
    let salt = Sha256::digest(ciphertext);
    let hkdf = Hkdf::<Sha256>::new(Some(&salt), shared);
    let mut info = b"VaultLedger/ML-KEM-1024/AES-256-GCM/v2/".to_vec();
    info.extend_from_slice(context);
    let mut key = Zeroizing::new([0u8; 32]);
    hkdf.expand(&info, key.as_mut())
        .map_err(|_| "Unable to derive encryption key.")?;
    Ok(key)
}
pub fn random<const N: usize>() -> Result<Zeroizing<[u8; N]>, String> {
    let mut bytes = Zeroizing::new([0u8; N]);
    getrandom::fill(bytes.as_mut()).map_err(|_| "Windows could not generate a secure key.")?;
    Ok(bytes)
}
pub fn fingerprint(material: &[u8]) -> String {
    use base64::{Engine, engine::general_purpose::STANDARD};
    STANDARD.encode(Sha256::digest(material))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn post_quantum_vault_rejects_tampering_and_wrong_keys() {
        let first = PostQuantumKey::from_seed(random::<64>().unwrap().as_ref()).unwrap();
        let second = PostQuantumKey::from_seed(random::<64>().unwrap().as_ref()).unwrap();
        let a = first.seal(b"private financial record", b"owner-a").unwrap();
        let b = first.seal(b"private financial record", b"owner-a").unwrap();
        assert_ne!(a, b);
        assert_eq!(
            &**first.open(&a, b"owner-a").unwrap(),
            b"private financial record"
        );
        assert!(second.open(&a, b"owner-a").is_err());
        assert!(first.open(&a, b"owner-b").is_err());
        for offset in [6, 1600, a.len() - 1] {
            let mut changed = a.clone();
            changed[offset] ^= 1;
            assert!(first.open(&changed, b"owner-a").is_err());
        }
    }
    #[test]
    fn private_keys_are_unique_and_portable_from_recovery() {
        let a = random::<96>().unwrap();
        let b = random::<96>().unwrap();
        assert_ne!(*a, *b);
        let key = PostQuantumKey::from_seed(&a[32..]).unwrap();
        let encrypted = key.seal(b"backup", b"backup-v2").unwrap();
        let restored = PostQuantumKey::from_seed(&a[32..]).unwrap();
        assert_eq!(
            &**restored.open(&encrypted, b"backup-v2").unwrap(),
            b"backup"
        );
    }
}
