use aes_gcm::{
    Aes256Gcm, KeyInit, Nonce,
    aead::{Aead, Payload},
};
use zeroize::Zeroizing;

pub fn seal(key: &[u8], plain: &[u8], context: &[u8]) -> Result<Vec<u8>, String> {
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|_| "Invalid encryption key.")?;
    let nonce: [u8; 12] = rand::random();
    let encrypted = cipher
        .encrypt(
            &Nonce::from(nonce),
            Payload {
                msg: plain,
                aad: context,
            },
        )
        .map_err(|_| "Unable to encrypt local data.")?;
    let mut out = b"VL01".to_vec();
    out.extend_from_slice(&nonce);
    out.extend(encrypted);
    Ok(out)
}
pub fn open(key: &[u8], encrypted: &[u8], context: &[u8]) -> Result<Zeroizing<Vec<u8>>, String> {
    if encrypted.len() < 32 || &encrypted[..4] != b"VL01" {
        return Err("Invalid encrypted local file.".into());
    }
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|_| "Invalid encryption key.")?;
    let nonce: [u8; 12] = encrypted[4..16]
        .try_into()
        .map_err(|_| "Invalid encrypted nonce.")?;
    cipher
        .decrypt(
            &Nonce::from(nonce),
            Payload {
                msg: &encrypted[16..],
                aad: context,
            },
        )
        .map(Zeroizing::new)
        .map_err(|_| {
            "Local data authentication failed. The file may be damaged or the PIN is incorrect."
                .into()
        })
}
pub fn validate_pin(pin: &str) -> Result<(), String> {
    if !(4..=12).contains(&pin.len()) || !pin.bytes().all(|b| b.is_ascii_digit()) {
        return Err("Use a PIN containing 4–12 digits.".into());
    }
    Ok(())
}
pub fn pin_key(pin: &str, pepper: &[u8], salt: &[u8]) -> Result<Zeroizing<[u8; 32]>, String> {
    validate_pin(pin)?;
    let mut input = Zeroizing::new(pin.as_bytes().to_vec());
    input.extend_from_slice(pepper);
    let params = argon2::Params::new(65536, 3, 1, Some(32))
        .map_err(|_| "PIN encryption configuration failed.")?;
    let kdf = argon2::Argon2::new(argon2::Algorithm::Argon2id, argon2::Version::V0x13, params);
    let mut key = Zeroizing::new([0u8; 32]);
    kdf.hash_password_into(&input, salt, key.as_mut())
        .map_err(|_| "PIN encryption failed.")?;
    Ok(key)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn local_encryption_is_authenticated_and_randomized() {
        let key = [7u8; 32];
        let a = seal(&key, b"sensitive balance 12345", b"owner-a").unwrap();
        let b = seal(&key, b"sensitive balance 12345", b"owner-a").unwrap();
        assert_ne!(a, b);
        assert!(!String::from_utf8_lossy(&a).contains("balance"));
        assert_eq!(
            &**open(&key, &a, b"owner-a").unwrap(),
            b"sensitive balance 12345"
        );
        assert!(open(&key, &a, b"owner-b").is_err());
        let mut changed = a.clone();
        changed[20] ^= 1;
        assert!(open(&key, &changed, b"owner-a").is_err());
        assert!(open(&[9; 32], &a, b"owner-a").is_err());
    }
    #[test]
    fn pin_requires_four_to_twelve_ascii_digits() {
        for pin in ["0000", "000012345678"] {
            assert!(validate_pin(pin).is_ok());
        }
        for pin in ["", "123", "1234567890123", "00xa", "１２３４"] {
            assert!(validate_pin(pin).is_err());
        }
    }
    #[test]
    fn pin_derivation_is_salted_and_peppered() {
        let a = pin_key("123456", &[4; 32], &[3; 16]).unwrap();
        assert_eq!(*a, *pin_key("123456", &[4; 32], &[3; 16]).unwrap());
        assert_ne!(*a, *pin_key("123456", &[5; 32], &[3; 16]).unwrap());
        assert_ne!(*a, *pin_key("654321", &[4; 32], &[3; 16]).unwrap());
        assert!(pin_key("123", &[4; 32], &[3; 16]).is_err());
    }
}
