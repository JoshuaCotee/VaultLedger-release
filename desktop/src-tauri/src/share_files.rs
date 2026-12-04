use crate::{
    DeviceState,
    post_quantum::{self, PostQuantumKey},
};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};
use tauri::State;
use zeroize::Zeroizing;
fn read(path: &std::path::Path, limit: u64) -> Result<Zeroizing<Vec<u8>>, String> {
    crate::files::read_bounded(path, limit as usize)
}
#[tauri::command]
pub fn share_export(state: State<'_, DeviceState>, snapshot: Value) -> Result<bool, String> {
    {
        let data = state
            .0
            .lock()
            .map_err(|_| "Device storage is unavailable.")?;
        data.local
            .as_ref()
            .ok_or("Unlock the vault first.")?
            .require_unlocked()?;
    }
    let id = uuid::Uuid::new_v4().to_string();
    let seed = post_quantum::random::<64>()?;
    let key = PostQuantumKey::from_seed(seed.as_ref())?;
    let plain =
        Zeroizing::new(serde_json::to_vec(&snapshot).map_err(|_| "Unable to create statement.")?);
    if plain.len() > 16 * 1024 * 1024 {
        return Err("Statement is too large.".into());
    }
    let encrypted = key.seal(&plain, format!("vaultledger/share-file/v2/{id}").as_bytes())?;
    let Some(path) = rfd::FileDialog::new()
        .set_file_name("Statement.vlshare")
        .save_file()
    else {
        return Ok(false);
    };
    let key_path = path.with_extension("vlkey");
    if path.exists() || key_path.exists() {
        return Err("Choose a new filename. Existing files were not changed.".into());
    }
    let secret = Zeroizing::new(STANDARD.encode(seed));
    let key_bytes = Zeroizing::new(format!(
        "{{\"format\":\"vaultledger-share-key\",\"version\":2,\"id\":\"{id}\",\"secret\":\"{}\"}}",
        secret.as_str()
    ));
    let body=serde_json::to_vec(&json!({"format":"vaultledger-share","version":2,"id":id,"encrypted":STANDARD.encode(encrypted)})).map_err(|_|"Unable to create statement.")?;
    crate::files::write_new(&key_path, key_bytes.as_bytes())?;
    crate::files::write_new(&path, &body)?;
    Ok(true)
}
#[tauri::command]
pub fn share_import() -> Result<Option<Value>, String> {
    let Some(path) = rfd::FileDialog::new()
        .set_title("Open encrypted statement")
        .add_filter("VaultLedger statement", &["vlshare"])
        .pick_file()
    else {
        return Ok(None);
    };
    let file: Value = serde_json::from_slice(&read(&path, 24 * 1024 * 1024)?)
        .map_err(|_| "Invalid statement.")?;
    if file["format"] != "vaultledger-share" || file["version"] != 2 {
        return Err("Unsupported statement format.".into());
    }
    let id = file["id"]
        .as_str()
        .filter(|id| crate::storage::valid_owner(id))
        .ok_or("Invalid statement.")?;
    let Some(path) = rfd::FileDialog::new()
        .set_title("Choose the statement's key")
        .add_filter("Statement key", &["vlkey"])
        .pick_file()
    else {
        return Ok(None);
    };
    let mut key_file: Value =
        serde_json::from_slice(&read(&path, 4096)?).map_err(|_| "Invalid statement key.")?;
    if key_file["format"] != "vaultledger-share-key"
        || key_file["version"] != 2
        || key_file["id"] != id
    {
        return Err("Statement and key do not match.".into());
    }
    let secret = match key_file["secret"].take() {
        Value::String(secret) => Zeroizing::new(secret),
        _ => return Err("Invalid statement key.".into()),
    };
    let seed = Zeroizing::new(
        STANDARD
            .decode(secret.as_bytes())
            .map_err(|_| "Invalid statement key.")?,
    );
    let key = PostQuantumKey::from_seed(&seed)?;
    let encrypted = STANDARD
        .decode(file["encrypted"].as_str().ok_or("Invalid statement.")?)
        .map_err(|_| "Invalid statement.")?;
    let plain = key.open(
        &encrypted,
        format!("vaultledger/share-file/v2/{id}").as_bytes(),
    )?;
    Ok(Some(
        serde_json::from_slice(&plain).map_err(|_| "Invalid statement data.")?,
    ))
}
