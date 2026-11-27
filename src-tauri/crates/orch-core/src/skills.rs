//! Instala o que os agentes precisam para falar com o ORCH:
//! - o CLI `orch` em `~/.orch/bin/` (copiado de junto do executável do app);
//! - a skill `orch` nas pastas de skills dos agentes que o usuário já tem (~/.claude, ~/.codex).

use std::path::{Path, PathBuf};

const EXE: &str = if cfg!(windows) { ".exe" } else { "" };

/// Pastas de agentes que aceitam skills (`<home>/<pasta>/skills/<nome>/SKILL.md`).
const AGENT_DIRS: &[&str] = &[".claude", ".codex"];

/// Home usada para as pastas dos agentes. `ORCH_AGENT_HOME` troca (testes).
pub fn agent_home() -> Option<PathBuf> {
    std::env::var_os("ORCH_AGENT_HOME").map(PathBuf::from).or_else(dirs::home_dir)
}

/// Grava `SKILL.md` em cada agente instalado (só se a pasta do agente já existe: não cria
/// ~/.codex em quem não usa Codex). Só reescreve se o conteúdo mudou. Devolve os arquivos gravados.
pub fn install_skill(home: &Path, name: &str, content: &str) -> std::io::Result<Vec<PathBuf>> {
    if name.is_empty() || !name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') {
        return Err(std::io::Error::other("nome de skill inválido"));
    }
    let mut out = Vec::new();
    for dir in AGENT_DIRS {
        let base = home.join(dir);
        if !base.is_dir() {
            continue;
        }
        let file = base.join("skills").join(name).join("SKILL.md");
        if std::fs::read_to_string(&file).is_ok_and(|cur| cur == content) {
            continue;
        }
        std::fs::create_dir_all(file.parent().unwrap())?;
        std::fs::write(&file, content)?;
        out.push(file);
    }
    Ok(out)
}

/// Pasta onde o CLI fica disponível para os terminais.
pub fn bin_dir(root: &Path) -> PathBuf {
    root.join("bin")
}

/// Copia `orch-cli` (que fica junto do app) para `<root>/bin/orch`. Só copia se mudou (tamanho ou
/// data). Se o arquivo de destino estiver em uso (Windows), mantém o antigo. Devolve o caminho.
pub fn install_cli(root: &Path, app_exe: &Path) -> std::io::Result<Option<PathBuf>> {
    let Some(dir) = app_exe.parent() else { return Ok(None) };
    let src = dir.join(format!("orch-cli{EXE}"));
    if !src.is_file() {
        return Ok(None);
    }
    let dst_dir = bin_dir(root);
    std::fs::create_dir_all(&dst_dir)?;
    let dst = dst_dir.join(format!("orch{EXE}"));
    let same = match (std::fs::metadata(&src), std::fs::metadata(&dst)) {
        (Ok(a), Ok(b)) => a.len() == b.len() && a.modified().ok() <= b.modified().ok(),
        _ => false,
    };
    if !same && let Err(e) = std::fs::copy(&src, &dst) {
        if dst.is_file() {
            return Ok(Some(dst)); // em uso: fica a versão anterior
        }
        return Err(e);
    }
    Ok(Some(dst))
}

/// PATH com a pasta do CLI na frente.
pub fn path_with(dir: &Path) -> String {
    let sep = if cfg!(windows) { ";" } else { ":" };
    let cur = std::env::var("PATH").unwrap_or_default();
    format!("{}{sep}{cur}", dir.display())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn skill_so_nos_agentes_instalados() {
        let home = tempfile::tempdir().unwrap();
        std::fs::create_dir(home.path().join(".claude")).unwrap();
        let w = install_skill(home.path(), "orch", "# oi").unwrap();
        assert_eq!(w.len(), 1);
        assert!(home.path().join(".claude/skills/orch/SKILL.md").is_file());
        assert!(!home.path().join(".codex").exists());
        // Sem mudança: não regrava
        assert!(install_skill(home.path(), "orch", "# oi").unwrap().is_empty());
        assert!(install_skill(home.path(), "../x", "#").is_err());
    }

    #[test]
    fn copia_o_cli() {
        let app = tempfile::tempdir().unwrap();
        let root = tempfile::tempdir().unwrap();
        let exe = app.path().join(format!("orch{EXE}"));
        assert!(install_cli(root.path(), &exe).unwrap().is_none());
        std::fs::write(app.path().join(format!("orch-cli{EXE}")), b"bin").unwrap();
        let dst = install_cli(root.path(), &exe).unwrap().unwrap();
        assert_eq!(std::fs::read(dst).unwrap(), b"bin");
    }
}
