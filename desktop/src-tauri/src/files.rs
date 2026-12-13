use std::{
    fs::OpenOptions,
    io::{Read, Write},
    path::Path,
};
use zeroize::Zeroizing;
pub fn read_bounded(path: &Path, limit: usize) -> Result<Zeroizing<Vec<u8>>, String> {
    let file = std::fs::File::open(path).map_err(|_| "Unable to read the selected file.")?;
    let mut bytes = Zeroizing::new(Vec::new());
    file.take(limit as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "Unable to read the selected file.")?;
    if bytes.len() > limit {
        return Err("The selected file is too large.".into());
    }
    Ok(bytes)
}
pub fn write_new(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut file = options
        .open(path)
        .map_err(|_| "Choose a new filename. Existing files were not changed.")?;
    file.write_all(bytes)
        .and_then(|_| file.sync_all())
        .map_err(|_| "Unable to finish saving the selected file.".into())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn file_limits_and_existing_backups_are_preserved() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("backup");
        write_new(&path, b"safe").unwrap();
        assert!(write_new(&path, b"replacement").is_err());
        assert_eq!(&**read_bounded(&path, 4).unwrap(), b"safe");
        assert!(read_bounded(&path, 3).is_err());
    }
}
