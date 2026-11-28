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

// ---------- árvore de arquivos (passo 6) ----------

#[derive(Serialize, Debug, Clone)]
pub struct Entry {
    pub name: String,
    pub path: String,
    pub dir: bool,
    pub size: u64,
    /// segundos desde 1970
    pub mtime: u64,
    pub link: bool,
}

/// Conteúdo de uma pasta (só um nível), pastas primeiro e por nome.
pub fn list_dir(dir: &str) -> Result<Vec<Entry>, String> {
    let mut out: Vec<Entry> = fs::read_dir(dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok())
        .map(|e| {
            let path = e.path();
            let link = e.file_type().map(|t| t.is_symlink()).unwrap_or(false);
            let meta = fs::metadata(&path).ok();
            Entry {
                name: e.file_name().to_string_lossy().into_owned(),
                path: path.to_string_lossy().into_owned(),
                dir: meta.as_ref().map(|m| m.is_dir()).unwrap_or(false),
                size: meta.as_ref().map(|m| m.len()).unwrap_or(0),
                mtime: meta
                    .and_then(|m| m.modified().ok())
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map(|d| d.as_secs())
                    .unwrap_or(0),
                link,
            }
        })
        .collect();
    out.sort_by(|a, b| b.dir.cmp(&a.dir).then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase())));
    Ok(out)
}

/// Operações de arquivo: "mkdir", "touch", "rename" (também move), "remove", "copy".
pub fn file_op(op: &str, path: &str, to: Option<&str>) -> Result<(), String> {
    let p = Path::new(path);
    let r = match op {
        "mkdir" => fs::create_dir_all(p),
        "touch" => {
            if p.exists() {
                return Err("already exists".into());
            }
            fs::File::create(p).map(|_| ())
        }
        "rename" => {
            let t = to.ok_or("missing target")?;
            if Path::new(t).exists() {
                return Err("target exists".into());
            }
            fs::rename(p, t)
        }
        "copy" if p.is_dir() => copy_tree(p, Path::new(to.ok_or("missing target")?)),
        "copy" => fs::copy(p, to.ok_or("missing target")?).map(|_| ()),
        "remove" => {
            if p.is_dir() {
                fs::remove_dir_all(p)
            } else {
                fs::remove_file(p)
            }
        }
        _ => return Err(format!("unknown op {op}")),
    };
    r.map_err(|e| e.to_string())
}

const SKIP: [&str; 6] = [".git", "node_modules", "target", "dist", ".next", ".venv"];

/// Busca por nome (`content = false`) ou dentro dos arquivos de texto (`content = true`).
/// Devolve no máximo `limit` resultados: (caminho, linha, trecho).
pub fn search(root: &str, query: &str, content: bool, limit: usize) -> Vec<(String, u32, String)> {
    let q = query.to_lowercase();
    let mut out = Vec::new();
    let mut stack = vec![PathBuf::from(root)];
    while let Some(dir) = stack.pop() {
        let Ok(rd) = fs::read_dir(&dir) else { continue };
        for e in rd.filter_map(|e| e.ok()) {
            if out.len() >= limit {
                return out;
            }
            let path = e.path();
            let name = e.file_name().to_string_lossy().into_owned();
            let is_dir = e.file_type().map(|t| t.is_dir()).unwrap_or(false);
            if is_dir {
                if !SKIP.contains(&name.as_str()) {
                    stack.push(path);
                }
                continue;
            }
            if !content {
                if fuzzy_match(&q, &name.to_lowercase()) {
                    out.push((path.to_string_lossy().into_owned(), 0, name));
                }
                continue;
            }
            if e.metadata().map(|m| m.len() > 2_000_000).unwrap_or(true) {
                continue;
            }
            let Ok(text) = fs::read_to_string(&path) else { continue };
            for (i, line) in text.lines().enumerate() {
                if line.to_lowercase().contains(&q) {
                    out.push((path.to_string_lossy().into_owned(), i as u32 + 1, line.trim().chars().take(160).collect()));
                    if out.len() >= limit {
                        return out;
                    }
                }
            }
        }
    }
    out
}

#[cfg(test)]
mod tree_tests {
    use super::*;

    #[test]
    fn list_op_search() {
        let d = std::env::temp_dir().join(format!("orch-tree-{}", std::process::id()));
        let ds = d.to_string_lossy().into_owned();
        file_op("mkdir", &format!("{ds}/sub"), None).unwrap();
        file_op("touch", &format!("{ds}/b.txt"), None).unwrap();
        fs::write(format!("{ds}/sub/a.md"), "hello\nAgulha aqui\n").unwrap();
        let l = list_dir(&ds).unwrap();
        assert_eq!(l.iter().map(|e| e.name.as_str()).collect::<Vec<_>>(), vec!["sub", "b.txt"]);
        assert_eq!(search(&ds, "agulha", true, 10)[0].1, 2);
        assert_eq!(search(&ds, "B.TX", false, 10).len(), 1);
        file_op("rename", &format!("{ds}/b.txt"), Some(&format!("{ds}/c.txt"))).unwrap();
        assert!(Path::new(&format!("{ds}/c.txt")).exists());
        file_op("remove", &ds, None).unwrap();
        assert!(!d.exists());
    }
}

/// Copia uma pasta inteira (backup). Pula `backups` e `rooms` (cópias e worktrees grandes).
fn copy_tree(from: &Path, to: &Path) -> std::io::Result<()> {
    fs::create_dir_all(to)?;
    for e in fs::read_dir(from)? {
        let e = e?;
        let name = e.file_name();
        if name == "backups" || name == "rooms" {
            continue;
        }
        let target = to.join(&name);
        if e.file_type()?.is_dir() {
            copy_tree(&e.path(), &target)?;
        } else {
            fs::copy(e.path(), target)?;
        }
    }
    Ok(())
}

/// Letras da busca em ordem dentro do nome ("ftb" acha "FileTreeBody"). Espaços são ignorados.
pub fn fuzzy_match(q: &str, name: &str) -> bool {
    let mut it = name.chars();
    q.chars().filter(|c| !c.is_whitespace()).all(|c| it.any(|n| n == c))
}

#[cfg(test)]
mod fuzzy_tests {
    #[test]
    fn letras_em_ordem() {
        assert!(super::fuzzy_match("ftb", "filetreebody.tsx"));
        assert!(super::fuzzy_match("tree", "filetreebody.tsx"));
        assert!(!super::fuzzy_match("btf", "filetreebody.tsx"));
    }
}
