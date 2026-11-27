//! Descobre quais CLIs de agente estão instalados (procura no PATH) e qual é o shell padrão.
//! O ORCH não instala nem traz agente nenhum: só usa o que o usuário já tem.

use std::path::{Path, PathBuf};

/// Procura um executável no PATH. No Windows testa as extensões do PATHEXT (.exe, .cmd…),
/// porque CLIs instalados via npm viram `claude.cmd`, `codex.cmd` etc.
pub fn which(name: &str) -> Option<PathBuf> {
    let path = std::env::var_os("PATH")?;
    find_in(name, std::env::split_paths(&path))
}

fn find_in(name: &str, dirs: impl Iterator<Item = PathBuf>) -> Option<PathBuf> {
    let exts: Vec<String> = if cfg!(windows) {
        std::env::var("PATHEXT")
            .unwrap_or_else(|_| ".COM;.EXE;.BAT;.CMD".into())
            .split(';')
            .filter(|e| !e.is_empty())
            .map(|e| e.to_lowercase())
            .collect()
    } else {
        vec![String::new()]
    };
    for dir in dirs {
        for ext in &exts {
            let candidate = dir.join(format!("{name}{ext}"));
            if is_executable(&candidate) {
                return Some(candidate);
            }
        }
    }
    None
}

fn is_executable(p: &Path) -> bool {
    match p.metadata() {
        Ok(m) if m.is_file() => {
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                m.permissions().mode() & 0o111 != 0
            }
            #[cfg(not(unix))]
            {
                true
            }
        }
        _ => false,
    }
}

/// Shell padrão: PowerShell 7 (pwsh) se existir, senão Windows PowerShell; no Unix, $SHELL.
pub fn default_shell() -> String {
    if cfg!(windows) {
        if which("pwsh").is_some() { "pwsh.exe".into() } else { "powershell.exe".into() }
    } else {
        std::env::var("SHELL").unwrap_or_else(|_| if cfg!(target_os = "macos") { "/bin/zsh".into() } else { "/bin/bash".into() })
    }
}

/// Para cada comando pedido, devolve o caminho encontrado (ou None).
pub fn detect(commands: &[String]) -> Vec<(String, Option<String>)> {
    commands
        .iter()
        .map(|c| (c.clone(), which(c).map(|p| p.display().to_string())))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn acha_executavel_numa_pasta() {
        let dir = tempfile::tempdir().unwrap();
        let name = if cfg!(windows) { "fake-agent.cmd" } else { "fake-agent" };
        let p = dir.path().join(name);
        std::fs::write(&p, "echo hi").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&p, std::fs::Permissions::from_mode(0o755)).unwrap();
        }
        assert_eq!(find_in("fake-agent", std::iter::once(dir.path().to_path_buf())), Some(p));
        assert_eq!(find_in("nao-existe", std::iter::once(dir.path().to_path_buf())), None);
    }

    #[test]
    fn shell_padrao_nao_vazio() {
        assert!(!default_shell().is_empty());
    }
}
