use crate::crypto;
use zeroize::Zeroizing;

const TAG: &[u8] = b"VLBI1";
const MAX_HANDLE: usize = 4096;
const INVALID: &str = "Invalid biometric device record. Use your recovery key.";

unsafe extern "C" {
    fn vl_biometry_type() -> i32;
    fn vl_biometry_key(
        handle: *mut u8,
        length: usize,
        capacity: usize,
        key: *mut u8,
        interactive: bool,
    ) -> isize;
}

pub fn name() -> Option<&'static str> {
    // SAFETY: No arguments or retained memory. This only checks availability.
    match unsafe { vl_biometry_type() } {
        1 => Some("Touch ID"),
        2 => Some("Face ID"),
        _ => None,
    }
}

pub fn is_biometric(record: &[u8]) -> bool {
    record.starts_with(TAG)
}

pub struct BiometricKey {
    key: Zeroizing<[u8; 32]>,
    handle: Vec<u8>,
}

impl BiometricKey {
    #[cfg(test)]
    pub fn fixture() -> Self {
        Self {
            key: Zeroizing::new([42; 32]),
            handle: vec![7; 500],
        }
    }

    fn derive(existing: &[u8], interactive: bool) -> Result<Self, String> {
        if existing.len() > MAX_HANDLE {
            return Err(INVALID.into());
        }
        let mut handle = vec![0; MAX_HANDLE];
        handle[..existing.len()].copy_from_slice(existing);
        let mut key = Zeroizing::new([0u8; 32]);
        // SAFETY: Swift accesses the two distinct buffers synchronously, writing
        // at most MAX_HANDLE bytes and exactly 32 key bytes on success.
        let result = unsafe {
            vl_biometry_key(
                handle.as_mut_ptr(),
                existing.len(),
                handle.len(),
                key.as_mut_ptr(),
                interactive,
            )
        };
        match result {
            -2 => return Err("Biometric verification cancelled.".into()),
            -3 => return Err("Biometric verification requires user interaction.".into()),
            n if n > 0 && n as usize <= MAX_HANDLE => handle.truncate(n as usize),
            _ => {
                return Err(
                    "Biometric verification failed. Try again or use your recovery key.".into(),
                );
            }
        }
        Ok(Self { key, handle })
    }

    pub async fn enroll() -> Result<Self, String> {
        tauri::async_runtime::spawn_blocking(|| Self::derive(&[], true))
            .await
            .map_err(|_| "Biometric setup was interrupted.")?
    }

    pub fn seal(&self, material: &[u8], owner: &str) -> Result<Vec<u8>, String> {
        let encrypted = crypto::seal(self.key.as_ref(), material, &context(owner))?;
        let length = (self.handle.len() as u32).to_be_bytes();
        Ok([TAG, &length, &self.handle, &encrypted].concat())
    }
}

fn context(owner: &str) -> Vec<u8> {
    format!("vaultledger/macos/biometric/v1/{owner}").into_bytes()
}

// The 96-byte recovery material plus 32 bytes of AES-GCM framing has a
// fixed length. An optional, independently Keychain-protected PIN follows.
pub fn parts(record: &[u8]) -> Result<(&[u8], &[u8]), String> {
    let full = record;
    let record = record.strip_prefix(TAG).ok_or(INVALID)?;
    let (length, rest) = record.split_first_chunk::<4>().ok_or(INVALID)?;
    let size = u32::from_be_bytes(*length) as usize;
    if !(66..=MAX_HANDLE).contains(&size) || rest.len() < size + 128 {
        return Err(INVALID.into());
    }
    Ok(full.split_at(TAG.len() + 4 + size + 128))
}

fn split(primary: &[u8]) -> (&[u8], &[u8]) {
    primary[TAG.len() + 4..].split_at(primary.len() - TAG.len() - 4 - 128)
}

pub async fn open(record: Vec<u8>, owner: String) -> Result<Zeroizing<Vec<u8>>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (primary, _) = parts(&record)?;
        let (handle, encrypted) = split(primary);
        let key = BiometricKey::derive(handle, true)?;
        crypto::open(key.key.as_ref(), encrypted, &context(&owner)).map_err(|_| INVALID.into())
    })
    .await
    .map_err(|_| "Biometric unlock was interrupted.")?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn secure_enclave_will_not_release_a_key_silently() {
        if name().is_some() {
            let error = BiometricKey::derive(&[], false)
                .err()
                .expect("approval required");
            assert!(error.contains("user interaction"));
        }
    }

    #[test]
    fn biometric_record_is_authenticated_and_bound_to_owner() {
        let key = BiometricKey::fixture();
        let record = key.seal(&[5; 96], "one").unwrap();
        assert!(is_biometric(&record));
        let (handle, encrypted) = split(parts(&record).unwrap().0);
        assert_eq!(handle, key.handle);
        assert_eq!(
            &**crypto::open(key.key.as_ref(), encrypted, &context("one")).unwrap(),
            &[5; 96]
        );
        assert!(crypto::open(key.key.as_ref(), encrypted, &context("two")).is_err());
        for i in 0..record.len() {
            assert!(parts(&record[..i]).is_err());
        }
    }
}
