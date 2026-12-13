#[cfg(not(target_os = "macos"))]
use zeroize::Zeroizing;

#[cfg(target_os = "macos")]
pub mod biometrics;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "macos")]
pub use macos::{protect, unprotect};

#[cfg(windows)]
pub fn protect(data: &[u8]) -> Result<Vec<u8>, String> {
    use windows::Win32::{
        Foundation::{HLOCAL, LocalFree},
        Security::Cryptography::{CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN, CryptProtectData},
    };
    let input = CRYPT_INTEGER_BLOB {
        cbData: u32::try_from(data.len()).map_err(|_| "Data too large.")?,
        pbData: data.as_ptr() as *mut u8,
    };
    let mut output = CRYPT_INTEGER_BLOB::default();
    unsafe {
        CryptProtectData(
            &input,
            None,
            None,
            None,
            None,
            CRYPTPROTECT_UI_FORBIDDEN,
            &mut output,
        )
        .map_err(|_| "Windows could not protect this device's data.")?;
        let bytes = std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
        let _ = LocalFree(Some(HLOCAL(output.pbData.cast())));
        Ok(bytes)
    }
}
#[cfg(windows)]
pub fn unprotect(data: &[u8]) -> Result<Zeroizing<Vec<u8>>, String> {
    use windows::Win32::{
        Foundation::{HLOCAL, LocalFree},
        Security::Cryptography::{
            CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN, CryptUnprotectData,
        },
    };
    let input = CRYPT_INTEGER_BLOB {
        cbData: u32::try_from(data.len()).map_err(|_| "Data too large.")?,
        pbData: data.as_ptr() as *mut u8,
    };
    let mut output = CRYPT_INTEGER_BLOB::default();
    unsafe {
        CryptUnprotectData(
            &input,
            None,
            None,
            None,
            None,
            CRYPTPROTECT_UI_FORBIDDEN,
            &mut output,
        )
        .map_err(|_| "This encrypted data belongs to another Windows account, or is damaged.")?;
        let bytes = Zeroizing::new(
            std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec(),
        );
        std::ptr::write_bytes(output.pbData, 0, output.cbData as usize);
        let _ = LocalFree(Some(HLOCAL(output.pbData.cast())));
        Ok(bytes)
    }
}
#[cfg(not(any(windows, target_os = "macos")))]
pub fn protect(_: &[u8]) -> Result<Vec<u8>, String> {
    Err("Device protection is unavailable on this platform.".into())
}
#[cfg(not(any(windows, target_os = "macos")))]
pub fn unprotect(_: &[u8]) -> Result<Zeroizing<Vec<u8>>, String> {
    Err("Device protection is unavailable on this platform.".into())
}

#[cfg(windows)]
pub async fn hello_available() -> bool {
    use windows::Security::Credentials::UI::{
        UserConsentVerifier, UserConsentVerifierAvailability,
    };
    match UserConsentVerifier::CheckAvailabilityAsync() {
        Ok(op) => matches!(op.await, Ok(UserConsentVerifierAvailability::Available)),
        Err(_) => false,
    }
}
#[cfg(not(windows))]
pub async fn hello_available() -> bool {
    false
}

#[cfg(windows)]
pub async fn verify_hello(hwnd: usize) -> Result<(), String> {
    use windows::{
        Foundation::IAsyncOperation,
        Security::Credentials::UI::{UserConsentVerificationResult, UserConsentVerifier},
        Win32::{Foundation::HWND, System::WinRT::IUserConsentVerifierInterop},
        core::HSTRING,
    };
    let operation: IAsyncOperation<UserConsentVerificationResult> = {
        let factory: IUserConsentVerifierInterop =
            windows::core::factory::<UserConsentVerifier, IUserConsentVerifierInterop>()
                .map_err(|_| "Windows Hello is not available.")?;
        unsafe {
            factory.RequestVerificationForWindowAsync(
                HWND(hwnd as *mut core::ffi::c_void),
                &HSTRING::from("Unlock your encrypted VaultLedger records"),
            )
        }
        .map_err(|_| "Unable to open Windows Hello.")?
    };
    match operation.await {
        Ok(UserConsentVerificationResult::Verified) => Ok(()),
        _ => Err("Windows Hello verification was cancelled or unsuccessful.".into()),
    }
}
