use std::fs;
use std::path::{Path, PathBuf};

use ruffle_core::backend::storage::StorageBackend;

/// Persistent disk storage backend for Flash SharedObject (.sol) saves scoped per game ID.
pub struct DiskSolStorageBackend {
    base_dir: PathBuf,
    game_dir: PathBuf,
}

impl DiskSolStorageBackend {
    pub fn new(base_dir: String, game_id: &str) -> Self {
        let root = PathBuf::from(base_dir);
        let safe_id: String = game_id
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() || c == '_' || c == '-' { c } else { '_' })
            .collect();
        let game_dir = root.join("sol_saves").join(safe_id);
        let _ = fs::create_dir_all(&game_dir);
        Self { base_dir: root, game_dir }
    }

    fn key_to_path(&self, name: &str) -> PathBuf {
        let clean: String = name
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.' { c } else { '_' })
            .collect();
        self.game_dir.join(format!("{clean}.sol"))
    }

    pub fn count_game_sol_files(&self) -> usize {
        fs::read_dir(&self.game_dir)
            .map(|iter| iter.filter_map(Result::ok).count())
            .unwrap_or(0)
    }

    pub fn write_snapshot(
        &self,
        path: &str,
        game_id: &str,
        avm_version: &str,
        payload: &[u8],
    ) -> Result<(), String> {
        let header = format!("VSF1\n{game_id}\n{avm_version}\n");
        let mut out = Vec::with_capacity(header.len() + payload.len());
        out.extend_from_slice(header.as_bytes());
        out.extend_from_slice(payload);
        if let Some(parent) = Path::new(path).parent() {
            let _ = fs::create_dir_all(parent);
        }
        fs::write(path, out).map_err(|e| format!("Snapshot write failed: {e}"))
    }

    pub fn read_snapshot(&self, path: &str) -> Result<Vec<u8>, String> {
        let data = fs::read(path).map_err(|e| format!("Snapshot read failed: {e}"))?;
        if !data.starts_with(b"VSF1\n") {
            return Err("Invalid VoltSWF snapshot magic header.".into());
        }
        Ok(data)
    }

    pub fn root_dir(&self) -> &Path {
        &self.base_dir
    }
}

impl StorageBackend for DiskSolStorageBackend {
    fn get(&self, name: &str) -> Option<Vec<u8>> {
        fs::read(self.key_to_path(name)).ok()
    }

    fn put(&mut self, name: &str, value: &[u8]) -> bool {
        if fs::create_dir_all(&self.game_dir).is_err() {
            return false;
        }
        fs::write(self.key_to_path(name), value).is_ok()
    }

    fn remove_key(&mut self, name: &str) {
        let _ = fs::remove_file(self.key_to_path(name));
    }
}
