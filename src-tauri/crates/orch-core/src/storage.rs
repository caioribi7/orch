//! Armazenamento local do ORCH em `~/.orch/` (ou `$ORCH_HOME`).
//!
//! Regras:
//! - Só aceita caminhos RELATIVOS dentro da raiz, sem `..`: o frontend nunca consegue ler ou
//!   escrever fora de `~/.orch/` por aqui.
//! - Escrita atômica: grava em `arquivo.tmp` e depois renomeia por cima do original.
//!   Se o app cair no meio da gravação, o arquivo antigo continua inteiro.

use std::fs;
use std::io::Write;
use std::path::{Component, Path, PathBuf};

#[derive(Debug, thiserror::Error)]
pub enum StorageError {
    #[error("caminho inválido: {0}")]
    InvalidPath(String),
    #[error("não foi possível encontrar a pasta do usuário")]
    NoHome,
    #[error("erro de E/S em {path}: {source}")]
    Io {
        path: String,
        #[source]
        source: std::io::Error,
    },
}

// Erros viram texto simples para o frontend.
impl serde::Serialize for StorageError {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&self.to_string())
    }
}

fn io(path: &Path, source: std::io::Error) -> StorageError {
    StorageError::Io { path: path.display().to_string(), source }
}

/// Extensões permitidas: o ORCH só guarda JSON e Markdown legíveis.
const ALLOWED_EXT: &[&str] = &["json", "md"];
/// Binários aceitos (imagens coladas nas notas).
const BINARY_EXT: &[&str] = &["png", "jpg", "jpeg", "gif", "webp"];

#[derive(Clone, Debug)]
pub struct Storage {
    root: PathBuf,
}

impl Storage {
    pub fn new(root: PathBuf) -> Self {
        Self { root }
    }

    /// `$ORCH_HOME` se existir; senão `~/.orch`.
    pub fn default_root() -> Result<PathBuf, StorageError> {
        if let Some(p) = std::env::var_os("ORCH_HOME") {
            return Ok(PathBuf::from(p));
        }
        Ok(dirs::home_dir().ok_or(StorageError::NoHome)?.join(".orch"))
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    /// Converte um caminho relativo do frontend num caminho seguro dentro da raiz.
    fn resolve(&self, rel: &str, require_ext: bool) -> Result<PathBuf, StorageError> {
        let p = Path::new(rel);
        // ":" e "\\" nunca aparecem nos caminhos do ORCH; recusar evita "C:\x" virar nome de arquivo no Linux/macOS.
        if rel.is_empty() || p.is_absolute() || rel.contains(':') || rel.contains('\\') {
            return Err(StorageError::InvalidPath(rel.into()));
        }
        for c in p.components() {
            match c {
                Component::Normal(_) => {}
                _ => return Err(StorageError::InvalidPath(rel.into())),
            }
        }
        if require_ext {
            let ok = p
                .extension()
                .and_then(|e| e.to_str())
                .is_some_and(|e| ALLOWED_EXT.contains(&e));
            if !ok {
                return Err(StorageError::InvalidPath(rel.into()));
            }
        }
        Ok(self.root.join(p))
    }

    pub fn read(&self, rel: &str) -> Result<Option<String>, StorageError> {
        let path = self.resolve(rel, true)?;
        match fs::read_to_string(&path) {
            Ok(s) => Ok(Some(s)),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(io(&path, e)),
        }
    }

    pub fn write(&self, rel: &str, contents: &str) -> Result<(), StorageError> {
        let path = self.resolve(rel, true)?;
        let dir = path.parent().unwrap_or(&self.root);
        fs::create_dir_all(dir).map_err(|e| io(dir, e))?;

        let mut tmp = path.clone().into_os_string();
        tmp.push(".tmp");
        let tmp = PathBuf::from(tmp);
        {
            let mut f = fs::File::create(&tmp).map_err(|e| io(&tmp, e))?;
            f.write_all(contents.as_bytes()).map_err(|e| io(&tmp, e))?;
            f.sync_all().map_err(|e| io(&tmp, e))?;
        }
        // No Windows e no Unix, rename substitui o destino de forma atômica.
        fs::rename(&tmp, &path).map_err(|e| io(&path, e))?;
        Ok(())
    }

    /// Grava uma imagem (colada numa nota). Só extensões de imagem, mesmo esquema atômico.
    pub fn write_bytes(&self, rel: &str, bytes: &[u8]) -> Result<PathBuf, StorageError> {
        let path = self.resolve(rel, false)?;
        let ok = path
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| BINARY_EXT.contains(&e.to_lowercase().as_str()));
        if !ok {
            return Err(StorageError::InvalidPath(rel.into()));
        }
        let dir = path.parent().unwrap_or(&self.root);
        fs::create_dir_all(dir).map_err(|e| io(dir, e))?;
        let mut tmp = path.clone().into_os_string();
        tmp.push(".tmp");
        let tmp = PathBuf::from(tmp);
        fs::write(&tmp, bytes).map_err(|e| io(&tmp, e))?;
        fs::rename(&tmp, &path).map_err(|e| io(&path, e))?;
        Ok(path)
    }

    /// Remove um arquivo ou uma pasta inteira (ex.: `workspaces/<id>`).
    pub fn remove(&self, rel: &str) -> Result<(), StorageError> {
        let path = self.resolve(rel, false)?;
        let res = if path.is_dir() { fs::remove_dir_all(&path) } else { fs::remove_file(&path) };
        match res {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(io(&path, e)),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store() -> (tempfile::TempDir, Storage) {
        let dir = tempfile::tempdir().unwrap();
        let s = Storage::new(dir.path().to_path_buf());
        (dir, s)
    }

    #[test]
    fn write_then_read_roundtrip() {
        let (_d, s) = store();
        s.write("workspaces/abc/canvas.json", "{\"ok\":true}").unwrap();
        assert_eq!(s.read("workspaces/abc/canvas.json").unwrap().as_deref(), Some("{\"ok\":true}"));
    }

    #[test]
    fn missing_file_is_none() {
        let (_d, s) = store();
        assert_eq!(s.read("state.json").unwrap(), None);
    }

    #[test]
    fn overwrite_leaves_no_tmp() {
        let (d, s) = store();
        s.write("state.json", "1").unwrap();
        s.write("state.json", "2").unwrap();
        assert_eq!(s.read("state.json").unwrap().as_deref(), Some("2"));
        assert!(!d.path().join("state.json.tmp").exists());
    }

    #[test]
    fn rejects_escape_and_absolute_paths() {
        let (_d, s) = store();
        for bad in ["../evil.json", "a/../../evil.json", "/etc/passwd.json", "C:\\x.json", "", "./a.json"] {
            assert!(s.write(bad, "x").is_err(), "deveria recusar {bad:?}");
        }
    }

    #[test]
    fn rejects_other_extensions() {
        let (_d, s) = store();
        assert!(s.write("script.sh", "x").is_err());
        assert!(s.write("state", "x").is_err());
    }

    #[test]
    fn bytes_only_images() {
        let (d, s) = store();
        s.write_bytes("workspaces/a/notes/assets/x.png", &[1, 2, 3]).unwrap();
        assert_eq!(fs::read(d.path().join("workspaces/a/notes/assets/x.png")).unwrap(), vec![1, 2, 3]);
        assert!(s.write_bytes("x.exe", &[1]).is_err());
        assert!(s.write_bytes("../x.png", &[1]).is_err());
    }

    #[test]
    fn remove_dir_and_missing_is_ok() {
        let (d, s) = store();
        s.write("workspaces/abc/canvas.json", "{}").unwrap();
        s.remove("workspaces/abc").unwrap();
        assert!(!d.path().join("workspaces/abc").exists());
        s.remove("workspaces/nao-existe").unwrap();
        assert!(s.remove("../fora").is_err());
    }
}
