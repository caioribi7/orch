//! Arquivos FORA de ~/.orch escolhidos pelo usuário (notas .md/.txt externas, mídia soltada no canvas).
//!
//! Regras de segurança simples:
//! - ler/escrever texto só em `.md`, `.markdown` e `.txt` (nada de sobrescrever um binário ou script);
//! - arquivos de até 5 MB (nota é texto; mais que isso é engano);
//! - escrita atômica (grava num .tmp e renomeia), igual ao armazenamento.

use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

const TEXT_EXT: &[&str] = &["md", "markdown", "txt"];
const MAX_TEXT: u64 = 5 * 1024 * 1024;

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct FileInfo {
    /// "file", "dir" ou "missing"
    pub kind: &'static str,
    pub size: u64,
    /// extensão em minúsculas, sem ponto ("" se não tiver)
    pub ext: String,
    pub name: String,
}

pub fn stat(path: &str) -> FileInfo {
    let p = Path::new(path);
    let name = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
    match fs::metadata(p) {
        Ok(m) if m.is_dir() => FileInfo { kind: "dir", size: 0, ext: String::new(), name },
        Ok(m) => FileInfo { kind: "file", size: m.len(), ext, name },
        Err(_) => FileInfo { kind: "missing", size: 0, ext, name },
    }
}

fn text_path(path: &str) -> Result<PathBuf, String> {
    let p = PathBuf::from(path);
    if !p.is_absolute() {
        return Err(format!("caminho precisa ser absoluto: {path}"));
    }
    let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
    if !TEXT_EXT.contains(&ext.as_str()) {
        return Err(format!("só .md, .markdown ou .txt: {path}"));
    }
    Ok(p)
}

/// Lê um arquivo de texto. `Ok(None)` se não existe.
pub fn read_text(path: &str) -> Result<Option<String>, String> {
    let p = text_path(path)?;
    match fs::metadata(&p) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e.to_string()),
        Ok(m) if m.len() > MAX_TEXT => return Err(format!("arquivo grande demais ({} bytes)", m.len())),
        Ok(_) => {}
    }
    let bytes = fs::read(&p).map_err(|e| e.to_string())?;
    Ok(Some(String::from_utf8_lossy(&bytes).into_owned()))
}

pub fn write_text(path: &str, contents: &str) -> Result<(), String> {
    let p = text_path(path)?;
    if contents.len() as u64 > MAX_TEXT {
        return Err("texto grande demais".into());
    }
    if let Some(dir) = p.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let mut tmp = p.clone().into_os_string();
    tmp.push(".orch-tmp");
    let tmp = PathBuf::from(tmp);
    {
        let mut f = fs::File::create(&tmp).map_err(|e| e.to_string())?;
        f.write_all(contents.as_bytes()).map_err(|e| e.to_string())?;
        f.sync_all().map_err(|e| e.to_string())?;
    }
    fs::rename(&tmp, &p).map_err(|e| e.to_string())
}

/// Grava uma imagem exportada (PNG/SVG) no caminho escolhido pelo usuário no diálogo "Salvar".
pub fn write_export(path: &str, bytes: &[u8]) -> Result<(), String> {
    let p = Path::new(path);
    if !p.is_absolute() {
        return Err(format!("caminho precisa ser absoluto: {path}"));
    }
    let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
    if ext != "png" && ext != "svg" {
        return Err(format!("só .png ou .svg: {path}"));
    }
    if bytes.len() > 64 * 1024 * 1024 {
        return Err("imagem grande demais".into());
    }
    fs::write(p, bytes).map_err(|e| e.to_string())
}

/// Decodifica base64 padrão (com ou sem `=`). Pequeno e sem dependência.
pub fn decode_base64(s: &str) -> Result<Vec<u8>, String> {
    fn val(c: u8) -> Option<u32> {
        match c {
            b'A'..=b'Z' => Some((c - b'A') as u32),
            b'a'..=b'z' => Some((c - b'a' + 26) as u32),
            b'0'..=b'9' => Some((c - b'0' + 52) as u32),
            b'+' | b'-' => Some(62),
            b'/' | b'_' => Some(63),
            _ => None,
        }
    }
    let clean: Vec<u8> = s.bytes().filter(|c| !c.is_ascii_whitespace() && *c != b'=').collect();
    let mut out = Vec::with_capacity(clean.len() * 3 / 4);
    for chunk in clean.chunks(4) {
        let mut n = 0u32;
        for (i, &c) in chunk.iter().enumerate() {
            n |= val(c).ok_or("base64 inválido")? << (18 - 6 * i);
        }
        out.push((n >> 16) as u8);
        if chunk.len() > 2 {
            out.push((n >> 8) as u8);
        }
        if chunk.len() > 3 {
            out.push(n as u8);
        }
        if chunk.len() == 1 {
            return Err("base64 inválido".into());
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn export_only_images() {
        let dir = std::env::temp_dir().join(format!("orch-export-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let png = dir.join("canvas.png");
        write_export(png.to_str().unwrap(), b"PNG").unwrap();
        assert_eq!(fs::read(&png).unwrap(), b"PNG");
        assert!(write_export(dir.join("x.exe").to_str().unwrap(), b"x").is_err());
        assert!(write_export("relativo.png", b"x").is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn base64() {
        assert_eq!(decode_base64("aGVsbG8=").unwrap(), b"hello");
        assert_eq!(decode_base64("aGk").unwrap(), b"hi");
        assert_eq!(decode_base64("").unwrap(), b"");
        assert!(decode_base64("a").is_err());
        assert!(decode_base64("@@@@").is_err());
    }

    #[test]
    fn texto_externo() {
        let dir = tempfile::tempdir().unwrap();
        let md = dir.path().join("sub/nota.md");
        let md = md.to_str().unwrap();
        assert_eq!(read_text(md).unwrap(), None);
        write_text(md, "# oi").unwrap();
        assert_eq!(read_text(md).unwrap().as_deref(), Some("# oi"));
        assert_eq!(stat(md).kind, "file");
        assert_eq!(stat(md).ext, "md");
        assert_eq!(stat(dir.path().to_str().unwrap()).kind, "dir");
        let sh = dir.path().join("x.sh");
        assert!(write_text(sh.to_str().unwrap(), "rm").is_err());
        assert!(write_text("relativo.md", "x").is_err());
    }
}
