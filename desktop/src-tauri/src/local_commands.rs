use crate::{
    DeviceData, DeviceState,
    local_vault::{LocalVault, Status},
    platform, post_quantum,
    storage::CacheRead,
};
use base64::{
    Engine,
    engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD},
};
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
fn validate_unlock(method: &str, pin: Option<&str>) -> Result<(), String> {
    if method == "hello" {
        return Ok(());
    }
    if method != "pin"
        || !pin.is_some_and(|value| {
            (6..=12).contains(&value.len()) && value.bytes().all(|b| b.is_ascii_digit())
        })
    {
        return Err("Use Windows Hello or a 6–12 digit PIN.".into());
    }
    Ok(())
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
async fn hello(window: &tauri::WebviewWindow) -> Result<(), String> {
    #[cfg(windows)]
    {
        let hwnd = window.hwnd().map_err(|_| "Unable to open Windows Hello.")?;
        platform::verify_hello(hwnd.0 as usize).await
    }
    #[cfg(not(windows))]
    {
        Err("Windows Hello is unavailable.".into())
    }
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
    validate_unlock(&method, pin.as_deref())?;
    if method == "hello" {
        hello(&window).await?;
    } else if method != "pin" || pin.is_none() {
        return Err("Choose Windows Hello or a PIN.").map_err(Into::into);
    }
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
        if method == "pin" { pin } else { None },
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
    if method == "hello" {
        hello(&window).await?;
    }
    let mut data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    let vault = local(&mut data)?;
    if method == "hello" {
        vault.unlock_hello_after_verification()
    } else {
        vault.unlock_pin(pin.ok_or("Enter your PIN.")?)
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
pub fn local_export_backup(state: State<'_, DeviceState>) -> Result<bool, String> {
    let backup = {
        let mut data = state
            .0
            .lock()
            .map_err(|_| "Device storage is unavailable.")?;
        local(&mut data)?.encrypted_backup()?
    };
    let Some(path) = rfd::FileDialog::new()
        .set_file_name("VaultLedger-Backup.vlvault")
        .save_file()
    else {
        return Ok(false);
    };
    crate::files::write_new(
        &path,
        &serde_json::to_vec(&backup).map_err(|_| "Unable to export backup.")?,
    )?;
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
) -> Result<Value, String> {
    validate_unlock(&method, pin.as_deref())?;
    if method == "hello" {
        hello(&window).await?;
    } else if method != "pin" || pin.is_none() {
        return Err("Choose device unlock.").map_err(Into::into);
    }
    let path = rfd::FileDialog::new()
        .add_filter("VaultLedger backup", &["vlvault"])
        .pick_file()
        .ok_or("No backup selected.")?;
    let backup = file_json(&path, 180 * 1024 * 1024)?;
    if backup["format"] != "vaultledger-local-backup" || backup["version"] != 2 {
        return Err("Unsupported backup.").map_err(Into::into);
    }
    let (owner, material) = recovery()?;
    if backup["owner"] != owner || backup["fingerprint"] != post_quantum::fingerprint(&material) {
        return Err("Backup and recovery key do not match.").map_err(Into::into);
    }
    let key = post_quantum::PostQuantumKey::from_seed(&material[32..])?;
    let encrypted = STANDARD
        .decode(backup["encrypted"].as_str().ok_or("Invalid backup.")?)
        .map_err(|_| "Invalid backup.")?;
    let plain = key.open(
        &encrypted,
        format!("vaultledger/local/v2/{owner}").as_bytes(),
    )?;
    let snapshot: Value = serde_json::from_slice(&plain).map_err(|_| "Invalid backup.")?;
    if snapshot["owner"] != owner {
        return Err("Backup owner mismatch.").map_err(Into::into);
    }
    let mut data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    let master = local(&mut data)?.create(
        owner.clone(),
        material,
        snapshot,
        if method == "pin" { pin } else { None },
    )?;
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
    validate_unlock(&method, pin.as_deref())?;
    let current = {
        let mut data = state
            .0
            .lock()
            .map_err(|_| "Device storage is unavailable.")?;
        local(&mut data)?.status()?.method
    };
    let recovered = recovery_key == Some(true);
    if recovered {
        let (owner, material) = recovery()?;
        let mut data = state
            .0
            .lock()
            .map_err(|_| "Device storage is unavailable.")?;
        let vault = local(&mut data)?;
        if vault.profile()?.ok_or("Create a vault first.")?.owner != owner {
            return Err("This key belongs to another vault.".into());
        }
        vault.unlock_recovery(material)?;
    } else if current.as_deref() == Some("pin") {
        let mut data = state
            .0
            .lock()
            .map_err(|_| "Device storage is unavailable.")?;
        local(&mut data)?.unlock_pin(old_pin.ok_or("Enter your current PIN.")?)?;
    }
    if (!recovered && current.as_deref() == Some("hello")) || method == "hello" {
        hello(&window).await?;
    }
    let mut data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    local(&mut data)?.set_device(if method == "pin" {
        Some(pin.ok_or("Enter a new PIN.")?)
    } else {
        None
    })
}
