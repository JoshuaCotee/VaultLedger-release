use crate::{crypto, post_quantum};
use security_framework::os::macos::keychain::SecKeychain;
use security_framework_sys::base::errSecItemNotFound;
use zeroize::Zeroizing;

const SERVICE: &str = "app.vaultledger.public";
const CONTEXT: &[u8] = b"vaultledger/macos/device/v1";
const UNAVAILABLE: &str = "Allow VaultLedger to access your Mac keychain and try again.";

#[cfg(not(test))]
fn account() -> String {
    "device-key-v1".into()
}

// Only a new vault or an authenticated PIN reset may provision a missing key.
// Never replace an existing item, including after a cancelled Keychain prompt.
fn device_key(create: bool) -> Result<Zeroizing<[u8; 32]>, String> {
    let keychain = SecKeychain::default().map_err(|_| UNAVAILABLE)?;
    let account = account();
    match keychain.find_generic_password(SERVICE, &account) {
        Ok((password, _)) => {
            let mut key = Zeroizing::new([0; 32]);
            if password.len() != key.len() {
                return Err("Invalid VaultLedger keychain item.".into());
            }
            key.copy_from_slice(&password);
            Ok(key)
        }
        Err(e) if e.code() == errSecItemNotFound && create => {
            let key = post_quantum::random::<32>()?;
            keychain
                .add_generic_password(SERVICE, &account, key.as_ref())
                .map_err(|_| UNAVAILABLE)?;
            Ok(key)
        }
        Err(e) if e.code() == errSecItemNotFound => Err(
            "This Mac is missing the device key. Use your recovery key to reset the PIN.".into(),
        ),
        Err(_) => Err(UNAVAILABLE.into()),
    }
}

pub fn protect(data: &[u8]) -> Result<Vec<u8>, String> {
    crypto::seal(device_key(true)?.as_ref(), data, CONTEXT)
}

pub fn unprotect(data: &[u8]) -> Result<Zeroizing<Vec<u8>>, String> {
    crypto::open(device_key(false)?.as_ref(), data, CONTEXT)
}

#[cfg(test)]
use tests::account;

#[cfg(test)]
mod tests {
    use super::*;

    // Each test gets its own temporary item, never the installed app's key.
    struct TestAccount(String);
    impl Drop for TestAccount {
        fn drop(&mut self) {
            if let Ok((_, item)) = SecKeychain::default()
                .and_then(|keychain| keychain.find_generic_password(SERVICE, &self.0))
            {
                item.delete();
            }
        }
    }
    thread_local! {
        static ACCOUNT: TestAccount = TestAccount(format!("test-{}", uuid::Uuid::new_v4()));
    }
    pub(super) fn account() -> String {
        ACCOUNT.with(|account| account.0.clone())
    }

    #[test]
    fn keychain_wrapper_authenticates_and_never_rekeys_on_read() {
        assert!(device_key(false).is_err());
        let mut wrapped = protect(b"device record").unwrap();
        assert_eq!(&**unprotect(&wrapped).unwrap(), b"device record");
        assert_ne!(wrapped, protect(b"device record").unwrap());
        wrapped[16] ^= 1;
        assert!(unprotect(&wrapped).is_err());
        let keychain = SecKeychain::default().unwrap();
        keychain
            .find_generic_password(SERVICE, &account())
            .unwrap()
            .1
            .delete();
        assert!(unprotect(&wrapped).is_err());
        assert!(keychain.find_generic_password(SERVICE, &account()).is_err());
    }
}
