use crate::local_vault::LocalVault;
use serde::{Deserialize, Serialize};
use std::{fs, path::PathBuf};

#[derive(Serialize, Deserialize)]
struct SavedLocation {
    version: u8,
    directory: PathBuf,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocationInfo {
    pub ready: bool,
    pub configured: bool,
    pub directory: String,
    pub default_directory: String,
    pub error: Option<String>,
}
pub struct Location {
    pub default_directory: PathBuf,
    config: PathBuf,
    pub directory: Option<PathBuf>,
    pub error: Option<String>,
}
impl Location {
    pub fn load(default_directory: PathBuf, config_directory: PathBuf) -> Result<Self, String> {
        let config = config_directory.join("data-location.json");
        let directory = if config.exists() {
            let bytes = fs::read(&config).map_err(|_| "Unable to read the saved data location.")?;
            if bytes.len() > 16384 {
                return Err("Invalid saved data location.".into());
            }
            let saved: SavedLocation =
                serde_json::from_slice(&bytes).map_err(|_| "Invalid saved data location.")?;
            if saved.version != 1 || !saved.directory.is_absolute() {
                return Err("Invalid saved data location.".into());
            }
            Some(saved.directory)
        } else if default_directory.join("vaultledger-local.sqlite").exists() {
            Some(default_directory.clone())
        } else {
            None
        };
        let location = Self {
            default_directory,
            config,
            directory,
            error: None,
        };
        if location.directory.is_some() && !location.config.exists() {
            location.save()?;
        }
        Ok(location)
    }
    fn save(&self) -> Result<(), String> {
        let directory = self
            .directory
            .clone()
            .ok_or("Choose a data folder first.")?;
        let bytes = serde_json::to_vec(&SavedLocation {
            version: 1,
            directory,
        })
        .map_err(|_| "Unable to encode data location.")?;
        fs::create_dir_all(self.config.parent().ok_or("Invalid config location.")?)
            .map_err(|_| "Unable to save the data location.")?;
        let temporary = self.config.with_extension("writing");
        fs::write(&temporary, bytes).map_err(|_| "Unable to save the data location.")?;
        fs::rename(temporary, &self.config)
            .map_err(|_| "Unable to finish saving the data location.".into())
    }
    pub fn open(&mut self) -> Option<LocalVault> {
        self.error = None;
        let directory = self.directory.as_ref()?;
        if !directory.join("vaultledger-local.sqlite").is_file() {
            self.error =
                Some("Your data folder is unavailable. Reconnect its drive, then retry.".into());
            return None;
        }
        match LocalVault::new(directory.clone()) {
            Ok(store) => Some(store),
            Err(error) => {
                self.error = Some(error);
                None
            }
        }
    }
    pub fn initialize(&mut self, directory: PathBuf) -> Result<LocalVault, String> {
        if self.directory.is_some() {
            return Err("This device already has a saved data folder. Reconnect that folder instead of creating a replacement.".into());
        }
        if !directory.is_absolute() {
            return Err("Choose an absolute folder path.".into());
        }
        let has_db = directory.join("vaultledger-local.sqlite").is_file();
        if !has_db
            && directory.exists()
            && fs::read_dir(&directory)
                .map_err(|_| "Unable to inspect the selected folder.")?
                .any(|entry| {
                    entry.map_or(true, |entry| {
                        directory != self.default_directory
                            || !entry.file_type().is_ok_and(|kind| kind.is_dir())
                            || !matches!(entry.file_name().to_str(), Some("EBWebView" | "logs"))
                    })
                })
        {
            return Err("Choose an empty folder. Existing files were not changed.".into());
        }
        fs::create_dir_all(&directory).map_err(|_| "Unable to create your data folder.")?;
        let store = LocalVault::new(directory.clone())?;
        self.directory = Some(directory);
        if let Err(error) = self.save() {
            self.directory = None;
            return Err(error);
        }
        self.error = None;
        Ok(store)
    }
    pub fn info(&self, ready: bool) -> LocationInfo {
        LocationInfo {
            ready,
            configured: self.directory.is_some(),
            directory: self
                .directory
                .as_ref()
                .unwrap_or(&self.default_directory)
                .display()
                .to_string(),
            default_directory: self.default_directory.display().to_string(),
            error: self.error.clone(),
        }
    }
}

#[cfg(all(test, any(windows, target_os = "macos")))]
mod tests {
    use super::*;
    use crate::post_quantum;
    use zeroize::Zeroizing;
    #[test]
    fn chosen_folder_survives_restart_without_creating_old_cache_files() {
        let temp = tempfile::tempdir().unwrap();
        let default = temp.path().join("default");
        let config = temp.path().join("config");
        let chosen = temp.path().join("chosen").join("VaultLedger Data");
        let mut location = Location::load(default.clone(), config.clone()).unwrap();
        let mut vault = location.initialize(chosen.clone()).unwrap();
        let owner = uuid::Uuid::new_v4().to_string();
        let material = post_quantum::random::<96>().unwrap();
        vault
            .create(
                owner.clone(),
                Zeroizing::new(material.to_vec()),
                serde_json::json!({"owner":owner,"test":"encrypted-folder-test"}),
                crate::local_vault::Enrollment::Pin("654321".into()),
            )
            .unwrap();
        drop(vault);
        assert!(!default.exists());
        assert!(!chosen.join("cache-key.bin").exists());
        assert!(!chosen.join("vaultledger.sqlite").exists());
        let mut restored = Location::load(default, config).unwrap();
        assert_eq!(restored.directory, Some(chosen));
        let mut vault = restored.open().unwrap();
        assert!(vault.read().is_err());
        vault.unlock_pin("654321".into()).unwrap();
        assert_eq!(
            vault.read().unwrap().payload.unwrap()["test"],
            "encrypted-folder-test"
        );
    }
    #[test]
    fn missing_drive_never_creates_a_replacement_vault() {
        let temp = tempfile::tempdir().unwrap();
        let directory = temp.path().join("data");
        let mut location = Location::load(directory.clone(), temp.path().join("config")).unwrap();
        drop(location.initialize(directory.clone()).unwrap());
        fs::remove_file(directory.join("vaultledger-local.sqlite")).unwrap();
        assert!(location.open().is_none());
        assert!(location.error.is_some());
        assert!(!directory.join("vaultledger-local.sqlite").exists());
        assert!(
            location
                .initialize(temp.path().join("replacement"))
                .is_err()
        );
    }
    #[test]
    fn foreign_folder_is_not_overwritten() {
        let temp = tempfile::tempdir().unwrap();
        let chosen = temp.path().join("data");
        fs::create_dir(&chosen).unwrap();
        fs::write(chosen.join("keep.txt"), "keep").unwrap();
        let mut location =
            Location::load(temp.path().join("default"), temp.path().join("config")).unwrap();
        assert!(location.initialize(chosen.clone()).is_err());
        assert_eq!(fs::read_to_string(chosen.join("keep.txt")).unwrap(), "keep");
    }
    #[test]
    fn fresh_default_folder_can_contain_webview_cache() {
        let temp = tempfile::tempdir().unwrap();
        let default = temp.path().join("default");
        fs::create_dir_all(default.join("EBWebView")).unwrap();
        let mut location = Location::load(default.clone(), temp.path().join("config")).unwrap();
        assert!(location.initialize(default).is_ok());
    }
}
