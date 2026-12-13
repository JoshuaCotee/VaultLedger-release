use crate::{
    DeviceData, DeviceState, backup, crypto,
    local_vault::{Enrollment, LocalVault, Status},
    post_quantum,
    storage::CacheRead,
};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use serde_json::{Value, json};
use tauri::State;
use zeroize::Zeroizing;
fn local(data: &mut DeviceData) -> Result<&mut LocalVault, String> {
    data.local
        .as_mut()
        .ok_or_else(|| "Choose or reconnect your data folder first.".into())
}

fn file_json(path: &std::path::Path, limit: usize) -> Result<Value, String> {
    let bytes = crate::files::read_bounded(path, limit)?;
    serde_json::from_slice(&bytes).map_err(|_| "The file format is invalid.".into())
}
#[tauri::command]
pub async fn csv_export(
    state: State<'_, DeviceState>,
    csv: String,
    template: bool,
) -> Result<bool, String> {
    let csv = Zeroizing::new(csv);
    {
        let mut data = state
            .0
            .lock()
            .map_err(|_| "Device storage is unavailable.")?;
        local(&mut data)?.require_unlocked()?;
    }
    if csv.len() > 32 * 1024 * 1024 || !csv.trim_start_matches('\u{feff}').starts_with("date,type,amount,description,reference,notes,currency,previous_balance,new_balance\r\n") {
        return Err("Invalid CSV export.".into());
    }
    let path = tauri::async_runtime::spawn_blocking(move || {
        rfd::FileDialog::new()
            .set_file_name(if template {
                "VaultLedger-Template.csv"
            } else {
                "VaultLedger-Transactions.csv"
            })
            .add_filter("CSV file", &["csv"])
            .save_file()
    })
    .await
    .map_err(|_| "Save was interrupted.")?;
    let Some(path) = path else {
        return Ok(false);
    };
    let mut data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    local(&mut data)?.require_unlocked()?;
    crate::files::write_new(&path, csv.as_bytes())?;
    Ok(true)
}
fn save_recovery(owner: &str, material: &[u8]) -> Result<(), String> {
    let path = rfd::FileDialog::new()
        .set_file_name("VaultLedger-Recovery.key")
        .save_file()
        .ok_or("Save a recovery key to continue.")?;
    let secret = Zeroizing::new(URL_SAFE_NO_PAD.encode(material));
    let bytes = Zeroizing::new(format!(
        "{{\"format\":\"vaultledger-local-recovery\",\"version\":2,\"owner\":\"{owner}\",\"secret\":\"{}\"}}",
        secret.as_str()
    ));
    crate::files::write_new(&path, bytes.as_bytes())
}
async fn enroll(
    _window: &tauri::WebviewWindow,
    method: &str,
    pin: Option<String>,
) -> Result<Enrollment, String> {
    match method {
        #[cfg(windows)]
        "hello" => {
            hello(_window).await?;
            Ok(Enrollment::Hello)
        }
        #[cfg(target_os = "macos")]
        "biometric" => {
            if let Some(pin) = &pin {
                crypto::validate_pin(pin)?;
            }
            let key = crate::platform::biometrics::BiometricKey::enroll().await?;
            Ok(Enrollment::Biometric(key, pin))
        }
        "pin" => {
            let pin = pin.ok_or("Enter a vault PIN.")?;
            crypto::validate_pin(&pin)?;
            Ok(Enrollment::Pin(pin))
        }
        _ => Err("This unlock method is unavailable on this device.".into()),
    }
}

#[cfg(target_os = "macos")]
async fn biometric_material(state: &State<'_, DeviceState>) -> Result<Zeroizing<Vec<u8>>, String> {
    // Do not hold the vault mutex while macOS is waiting for the user.
    let (record, profile) = {
        let mut data = state
            .0
            .lock()
            .map_err(|_| "Device storage is unavailable.")?;
        let vault = local(&mut data)?;
        (
            vault.device_bytes()?,
            vault.profile()?.ok_or("Create a vault first.")?,
        )
    };
    let material = crate::platform::biometrics::open(record.clone(), profile.owner).await?;
    let mut data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    if local(&mut data)?.device_bytes()? != record
        || post_quantum::fingerprint(&material) != profile.fingerprint
    {
        return Err("Device unlock changed. Try again.".into());
    }
    Ok(material)
}

fn recovery() -> Result<(String, Zeroizing<Vec<u8>>), String> {
    let path = rfd::FileDialog::new()
        .set_title("Choose your VaultLedger recovery key")
        .add_filter("Recovery key", &["key"])
        .pick_file()
        .ok_or("No recovery key selected.")?;
    let mut value = file_json(&path, 4096)?;
    if value["format"] != "vaultledger-local-recovery" || value["version"] != 2 {
        return Err("Choose a local-vault recovery key.").map_err(Into::into);
    }
    let owner = value["owner"]
        .as_str()
        .ok_or("Invalid recovery key.")?
        .to_string();
    if !crate::storage::valid_owner(&owner) {
        return Err("Invalid recovery key.".into());
    }
    let secret = match value["secret"].take() {
        Value::String(secret) => Zeroizing::new(secret),
        _ => return Err("Invalid recovery key.".into()),
    };
    let material = Zeroizing::new(
        URL_SAFE_NO_PAD
            .decode(secret.as_bytes())
            .map_err(|_| "Invalid recovery key.")?,
    );
    if material.len() != 96 {
        return Err("Invalid recovery key.").map_err(Into::into);
    }
    Ok((owner, material))
}
#[cfg(windows)]
async fn hello(window: &tauri::WebviewWindow) -> Result<(), String> {
    let hwnd = window.hwnd().map_err(|_| "Unable to open Windows Hello.")?;
    crate::platform::verify_hello(hwnd.0 as usize).await
}
fn empty(owner: &str) -> Value {
    json!({"version":2,"owner":owner,"records":{"accounts":[],"transactions":[],"audits":[]},"preferences":null,"archives":[]})
}
#[tauri::command]
pub fn local_status(state: State<'_, DeviceState>) -> Result<Status, String> {
    let mut data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    local(&mut data)?.status()
}
#[tauri::command]
pub async fn local_create(
    window: tauri::WebviewWindow,
    state: State<'_, DeviceState>,
    method: String,
    pin: Option<String>,
) -> Result<Value, String> {
    let enrollment = enroll(&window, &method, pin).await?;
    let owner = uuid::Uuid::new_v4().to_string();
    let material = post_quantum::random::<96>()?;
    save_recovery(&owner, material.as_ref())?;
    let mut data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    let master = local(&mut data)?.create(
        owner.clone(),
        Zeroizing::new(material.to_vec()),
        empty(&owner),
        enrollment,
    )?;
    Ok(json!({"owner":owner,"master":master}))
}
#[tauri::command]
pub async fn local_unlock(
    window: tauri::WebviewWindow,
    state: State<'_, DeviceState>,
    method: String,
    pin: Option<String>,
) -> Result<String, String> {
    #[cfg(not(windows))]
    let _ = &window;
    #[cfg(windows)]
    if method == "hello" {
        hello(&window).await?;
    }
    #[cfg(target_os = "macos")]
    if method == "pin_to_biometric" {
        let pending = {
            let mut data = state
                .0
                .lock()
                .map_err(|_| "Device storage is unavailable.")?;
            local(&mut data)?.begin_biometric_setup(pin.ok_or("Enter your vault PIN.")?)?
        };
        let key = crate::platform::biometrics::BiometricKey::enroll().await?;
        let mut data = state
            .0
            .lock()
            .map_err(|_| "Device storage is unavailable.")?;
        return local(&mut data)?.finish_biometric_setup(pending, key);
    }
    #[cfg(target_os = "macos")]
    if method == "biometric" {
        let material = biometric_material(&state).await?;
        let mut data = state
            .0
            .lock()
            .map_err(|_| "Device storage is unavailable.")?;
        return local(&mut data)?.unlock_recovery(material);
    }
    let mut data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    let vault = local(&mut data)?;
    match method.as_str() {
        #[cfg(windows)]
        "hello" => vault.unlock_hello_after_verification(),
        "pin" => vault.unlock_pin(pin.ok_or("Enter your PIN.")?),
        _ => Err("This unlock method is unavailable on this device.".into()),
    }
}
#[tauri::command]
pub fn local_lock(state: State<'_, DeviceState>) -> Result<(), String> {
    let mut data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    if let Some(vault) = data.local.as_mut() {
        vault.lock();
    }
    Ok(())
}
#[tauri::command]
pub fn local_read(state: State<'_, DeviceState>) -> Result<CacheRead, String> {
    let mut data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    local(&mut data)?.read()
}
#[tauri::command]
pub fn local_write(
    state: State<'_, DeviceState>,
    revision: u64,
    payload: Value,
) -> Result<u64, String> {
    let mut data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    local(&mut data)?.write(revision, payload)
}
#[tauri::command]
pub async fn local_export_backup(
    state: State<'_, DeviceState>,
    backup_pin: String,
) -> Result<bool, String> {
    let backup = {
        let pin = Zeroizing::new(backup_pin);
        let mut data = state
            .0
            .lock()
            .map_err(|_| "Device storage is unavailable.")?;
        local(&mut data)?.encrypted_backup(&pin)?
    };
    let Some(path) = rfd::FileDialog::new()
        .set_file_name("VaultLedger-Backup.vlvault")
        .add_filter("VaultLedger backup", &["vlvault"])
        .save_file()
    else {
        return Ok(false);
    };
    crate::files::write_new(&path, &backup)?;
    Ok(true)
}
#[tauri::command]
pub fn local_recovery_unlock(state: State<'_, DeviceState>) -> Result<String, String> {
    let (owner, material) = recovery()?;
    let mut data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    let vault = local(&mut data)?;
    if vault.profile()?.ok_or("No local vault found.")?.owner != owner {
        return Err("This key belongs to another vault.").map_err(Into::into);
    }
    vault.unlock_recovery(material)
}
#[tauri::command]
pub async fn local_restore_backup(
    window: tauri::WebviewWindow,
    state: State<'_, DeviceState>,
    method: String,
    pin: Option<String>,
    backup_pin: Option<String>,
) -> Result<Value, String> {
    let backup_pin = backup_pin.map(Zeroizing::new);
    let path = rfd::FileDialog::new()
        .add_filter("VaultLedger backup", &["vlvault"])
        .pick_file()
        .ok_or("No backup selected.")?;
    let bytes = crate::files::read_bounded(&path, 180 * 1024 * 1024)?;
    let (owner, material) = recovery()?;
    let snapshot = backup::restore(
        &bytes,
        &owner,
        &material,
        backup_pin.as_ref().map(|p| p.as_str()),
    )?;
    drop(bytes);
    drop(backup_pin);
    let enrollment = enroll(&window, &method, pin).await?;
    let mut data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    let master = local(&mut data)?.create(owner.clone(), material, snapshot, enrollment)?;
    Ok(json!({"owner":owner,"master":master}))
}
#[tauri::command]
pub async fn local_change_device(
    window: tauri::WebviewWindow,
    state: State<'_, DeviceState>,
    method: String,
    pin: Option<String>,
    old_pin: Option<String>,
    recovery_key: Option<bool>,
) -> Result<(), String> {
    let current = {
        let mut data = state
            .0
            .lock()
            .map_err(|_| "Device storage is unavailable.")?;
        let vault = local(&mut data)?;
        vault.require_unlocked()?;
        vault.status()?.method.ok_or("Create a vault first.")?
    };
    if recovery_key == Some(true) {
        let (owner, material) = recovery()?;
        let mut data = state
            .0
            .lock()
            .map_err(|_| "Device storage is unavailable.")?;
        let profile = local(&mut data)?
            .profile()?
            .ok_or("Create a vault first.")?;
        if profile.owner != owner || post_quantum::fingerprint(&material) != profile.fingerprint {
            return Err("This key belongs to another vault.".into());
        }
    } else {
        match current.as_str() {
            "pin" => {
                let mut data = state
                    .0
                    .lock()
                    .map_err(|_| "Device storage is unavailable.")?;
                local(&mut data)?.unlock_pin(old_pin.ok_or("Enter your current PIN.")?)?;
            }
            #[cfg(windows)]
            "hello" => {
                if method != "hello" {
                    hello(&window).await?;
                }
            }
            #[cfg(target_os = "macos")]
            "biometric" => {
                if let Some(current_pin) = old_pin {
                    let mut data = state
                        .0
                        .lock()
                        .map_err(|_| "Device storage is unavailable.")?;
                    local(&mut data)?.unlock_pin(current_pin)?;
                } else {
                    biometric_material(&state).await?;
                    if method == "biometric" {
                        // Keep the existing enclave key when only the fallback changes.
                        let mut data = state
                            .0
                            .lock()
                            .map_err(|_| "Device storage is unavailable.")?;
                        return local(&mut data)?.set_fallback(pin);
                    }
                }
            }
            _ => return Err("Use your recovery key to change device unlock.".into()),
        }
    }
    let enrollment = enroll(&window, &method, pin).await?;
    let mut data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    local(&mut data)?.set_device(enrollment)
}
