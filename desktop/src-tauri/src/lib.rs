mod backup;
mod crypto;
mod files;
mod local_commands;
mod local_vault;
mod location;
mod platform;
mod post_quantum;
mod share_files;
mod storage;
use std::sync::Mutex;
use tauri::{Manager, State};
struct DeviceData {
    location: location::Location,
    local: Option<local_vault::LocalVault>,
}
struct DeviceState(Mutex<DeviceData>);
#[tauri::command]
fn storage_location_info(state: State<'_, DeviceState>) -> Result<location::LocationInfo, String> {
    let data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    Ok(data.location.info(data.local.is_some()))
}
#[tauri::command]
fn storage_initialize_default(
    state: State<'_, DeviceState>,
) -> Result<location::LocationInfo, String> {
    let mut data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    let directory = data.location.default_directory.clone();
    if data.local.is_none() {
        data.local = Some(data.location.initialize(directory)?);
    }
    Ok(data.location.info(true))
}
#[tauri::command]
fn storage_retry(state: State<'_, DeviceState>) -> Result<location::LocationInfo, String> {
    let mut data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    if data.local.is_none() {
        data.local = data.location.open();
    }
    Ok(data.location.info(data.local.is_some()))
}
#[tauri::command]
async fn storage_choose_folder(
    state: State<'_, DeviceState>,
) -> Result<Option<location::LocationInfo>, String> {
    {
        let data = state
            .0
            .lock()
            .map_err(|_| "Device storage is unavailable.")?;
        if data.location.directory.is_some() {
            return Err("This device already has a saved data location.".into());
        }
    }
    let chosen = tauri::async_runtime::spawn_blocking(|| {
        rfd::FileDialog::new()
            .set_title("Choose a drive or folder for VaultLedger Data")
            .pick_folder()
    })
    .await
    .map_err(|_| "Folder selection was interrupted.")?;
    let Some(chosen) = chosen else {
        return Ok(None);
    };
    let chosen = chosen
        .canonicalize()
        .map_err(|_| "The selected folder is unavailable.")?;
    let directory = if chosen
        .file_name()
        .is_some_and(|name| name == "VaultLedger Data")
    {
        chosen
    } else {
        chosen.join("VaultLedger Data")
    };
    let mut data = state
        .0
        .lock()
        .map_err(|_| "Device storage is unavailable.")?;
    data.local = Some(data.location.initialize(directory)?);
    Ok(Some(data.location.info(true)))
}
#[tauri::command]
async fn hello_available() -> bool {
    platform::hello_available().await
}
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .setup(|app| {
            let default_directory = app.path().app_local_data_dir()?;
            // Keep the vault separate from macOS WebKit and application state.
            #[cfg(target_os = "macos")]
            let default_directory = default_directory.join("VaultLedger Data");
            let mut location =
                location::Location::load(default_directory, app.path().app_config_dir()?)
                    .map_err(std::io::Error::other)?;
            let local = location.open();
            app.manage(DeviceState(Mutex::new(DeviceData { location, local })));
            tauri::WebviewWindowBuilder::new(
                app,
                "main",
                tauri::WebviewUrl::App("index.html".into()),
            )
            .title("VaultLedger")
            .decorations(cfg!(target_os = "macos"))
            .inner_size(1320.0, 900.0)
            .min_inner_size(400.0, 600.0)
            .center()
            .on_navigation(|url| {
                let local = url.scheme() == "tauri" && url.host_str() == Some("localhost")
                    || url.host_str() == Some("tauri.localhost");
                let dev = cfg!(debug_assertions)
                    && [Some("localhost"), Some("127.0.0.1")].contains(&url.host_str())
                    && url.port() == Some(1420);
                local || dev
            })
            .build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            local_commands::csv_export,
            share_files::share_export,
            share_files::share_import,
            local_commands::local_status,
            local_commands::local_create,
            local_commands::local_unlock,
            local_commands::local_lock,
            local_commands::local_read,
            local_commands::local_write,
            local_commands::local_export_backup,
            local_commands::local_restore_backup,
            local_commands::local_recovery_unlock,
            local_commands::local_change_device,
            storage_location_info,
            storage_initialize_default,
            storage_choose_folder,
            storage_retry,
            hello_available,
        ])
        .run(tauri::generate_context!())
        .expect("VaultLedger could not start. No financial data was printed.");
}
