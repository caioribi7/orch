//! Arquivos no diretório do PROJETO do usuário (fora de ~/.orch). Só operações bem específicas:
//! - CLAUDE.md / AGENTS.md: o ORCH mantém um bloco próprio entre marcadores e não toca no resto;
//! - exportar/descobrir papéis em `role.json`;
//! - ler uma pasta de temas (iTerm2/Ghostty) escolhida pelo usuário.

use std::fs;
use std::path::{Path, PathBuf};

pub const BEGIN: &str = "<!-- ORCH:BEGIN (gerado pelo ORCH a partir das instruções do workspace; edite lá) -->";
pub const END: &str = "<!-- ORCH:END -->";
const BEGIN_PREFIX: &str = "<!-- ORCH:BEGIN";

/// Insere, atualiza ou remove o bloco do ORCH num texto existente. Função pura (testável).
pub fn merge_block(existing: &str, content: &str) -> String {
    let content = content.trim();
    let block = if content.is_empty() { String::new() } else { format!("{BEGIN}\n{content}\n{END}") };

    let (before, after) = match (existing.find(BEGIN_PREFIX), existing.find(END)) {
        (Some(b), Some(e)) if e > b => (&existing[..b], &existing[e + END.len()..]),
        _ => (existing, ""),
    };
    let parts: Vec<&str> = [before.trim_end(), block.as_str(), after.trim_start_matches(['\r', '\n']).trim_end()]
        .into_iter()
        .filter(|p| !p.is_empty())
        .collect();
    if parts.is_empty() {
        return String::new();
    }
    format!("{}\n", parts.join("\n\n"))
}

fn project_dir(dir: &str) -> Result<PathBuf, String> {
    let p = PathBuf::from(dir);
    if dir.trim().is_empty() || !p.is_dir() {
        return Err(format!("diretório do projeto não existe: {dir}"));
    }
    Ok(p)
}

/// Atualiza CLAUDE.md e AGENTS.md do projeto. Arquivo que não existe só é criado se houver conteúdo.
/// Devolve os caminhos que mudaram.
pub fn sync_instructions(dir: &str, content: &str) -> Result<Vec<String>, String> {
    let root = project_dir(dir)?;
    let mut written = vec![];
    for name in ["CLAUDE.md", "AGENTS.md"] {
        let path = root.join(name);
        let existing = fs::read_to_string(&path).unwrap_or_default();
        if existing.is_empty() && content.trim().is_empty() {
            continue;
        }
        let next = merge_block(&existing, content);
        if next != existing {
            fs::write(&path, next).map_err(|e| format!("{name}: {e}"))?;
            written.push(path.display().to_string());
        }
    }
    Ok(written)
}

/// Lê o bloco atual do ORCH em CLAUDE.md (para mostrar na tela de edição).
pub fn read_block(dir: &str) -> Option<String> {
    let text = fs::read_to_string(Path::new(dir).join("CLAUDE.md")).ok()?;
    let b = text.find(BEGIN_PREFIX)?;
    let b = b + text[b..].find('\n')? + 1;
    let e = text.find(END)?;
    (e >= b).then(|| text[b..e].trim().to_string())
}

fn safe_name(name: &str) -> String {
    let s: String = name
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '-' || c == '_' { c.to_lowercase().next().unwrap_or(c) } else { '-' })
        .collect();
    let s = s.trim_matches('-').to_string();
    if s.is_empty() { "papel".into() } else { s }
}

/// Grava `<projeto>/.orch/roles/<nome>.role.json`.
pub fn export_role(dir: &str, name: &str, json: &str) -> Result<String, String> {
    let root = project_dir(dir)?;
    let folder = root.join(".orch").join("roles");
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let path = folder.join(format!("{}.role.json", safe_name(name)));
    fs::write(&path, json).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}

/// Procura `role.json` / `*.role.json` até 4 níveis, pulando pastas pesadas.
pub fn scan_roles(dir: &str) -> Result<Vec<(String, String)>, String> {
    let root = project_dir(dir)?;
    let mut out = vec![];
    walk(&root, 0, &mut out);
    Ok(out)
}

fn walk(dir: &Path, depth: usize, out: &mut Vec<(String, String)>) {
    if depth > 4 || out.len() >= 200 {
        return;
    }
    let Ok(rd) = fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        let p = e.path();
        let name = e.file_name().to_string_lossy().to_string();
        if p.is_dir() {
            if matches!(name.as_str(), "node_modules" | ".git" | "target" | "dist" | "build" | ".venv" | "vendor") {
                continue;
            }
            walk(&p, depth + 1, out);
        } else if name == "role.json" || name.ends_with(".role.json") {
            if let Ok(text) = fs::read_to_string(&p) {
                if text.len() < 200_000 {
                    out.push((p.display().to_string(), text));
                }
            }
        }
    }
}

/// Lê arquivos de tema de uma pasta (não recursivo, até 300 arquivos pequenos).
pub fn read_theme_dir(dir: &str) -> Result<Vec<(String, String)>, String> {
    let rd = fs::read_dir(dir).map_err(|e| e.to_string())?;
    let mut out = vec![];
    for e in rd.flatten().take(300) {
        let p = e.path();
        if !p.is_file() {
            continue;
        }
        let name = e.file_name().to_string_lossy().to_string();
        let ext = p.extension().and_then(|x| x.to_str()).unwrap_or("").to_lowercase();
        if !(ext.is_empty() || ext == "itermcolors" || ext == "conf" || ext == "ghostty") {
            continue;
        }
        if e.metadata().map(|m| m.len() > 256_000).unwrap_or(true) {
            continue;
        }
        if let Ok(text) = fs::read_to_string(&p) {
            out.push((name, text));
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cria_bloco_e_preserva_o_resto() {
        let a = merge_block("", "use pnpm");
        assert!(a.starts_with(BEGIN) && a.contains("use pnpm") && a.trim_end().ends_with(END));
        let mine = "# Meu projeto\n\nregras minhas\n";
        let b = merge_block(mine, "use pnpm");
        assert!(b.starts_with("# Meu projeto\n\nregras minhas\n\n<!-- ORCH:BEGIN"));
        let c = merge_block(&b, "use npm");
        assert!(c.contains("use npm") && !c.contains("use pnpm") && c.starts_with("# Meu projeto"));
        assert_eq!(c.matches("ORCH:BEGIN").count(), 1);
        let d = merge_block(&c, "  ");
        assert_eq!(d, "# Meu projeto\n\nregras minhas\n");
    }

    #[test]
    fn texto_depois_do_bloco_fica() {
        let t = format!("topo\n\n{BEGIN}\nvelho\n{END}\n\nrodapé\n");
        let r = merge_block(&t, "novo");
        assert!(r.contains("topo") && r.contains("novo") && r.contains("rodapé") && !r.contains("velho"));
        assert!(r.find("novo").unwrap() < r.find("rodapé").unwrap());
    }

    #[test]
    fn sync_le_bloco_exporta_e_descobre_papel() {
        let dir = tempfile::tempdir().unwrap();
        let d = dir.path().to_str().unwrap();
        fs::write(dir.path().join("CLAUDE.md"), "# já existia\n").unwrap();
        let w = sync_instructions(d, "teste 123").unwrap();
        assert_eq!(w.len(), 2);
        assert_eq!(read_block(d).as_deref(), Some("teste 123"));
        assert!(fs::read_to_string(dir.path().join("CLAUDE.md")).unwrap().starts_with("# já existia"));
        let p = export_role(d, "Revisor Sênior!", "{\"name\":\"x\"}").unwrap();
        assert!(p.ends_with("revisor-sênior.role.json"), "{p}");
        fs::create_dir_all(dir.path().join("node_modules/x")).unwrap();
        fs::write(dir.path().join("node_modules/x/role.json"), "{}").unwrap();
        assert_eq!(scan_roles(d).unwrap().len(), 1);
        assert!(sync_instructions("C:/nao/existe/mesmo", "x").is_err());
    }

    #[test]
    fn le_pasta_de_temas() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("Meu.itermcolors"), "<plist/>").unwrap();
        fs::write(dir.path().join("ghost"), "background = 000000").unwrap();
        fs::write(dir.path().join("foto.png"), "x").unwrap();
        let r = read_theme_dir(dir.path().to_str().unwrap()).unwrap();
        assert_eq!(r.len(), 2);
    }
}
