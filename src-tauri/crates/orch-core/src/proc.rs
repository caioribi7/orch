//! Rodar um comando curto e esperar a saída (tmux kill-session, scp, ssh mkdir…).
//! Para processos interativos o ORCH usa o PTY (pty.rs); aqui é só "rodar e pegar o resultado".

use serde::Serialize;
use std::process::Command;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcOutput {
    pub code: Option<i32>,
    pub stdout: String,
    pub stderr: String,
}

pub fn run(program: &str, args: &[String], cwd: Option<&str>) -> Result<ProcOutput, String> {
    let mut cmd = Command::new(program);
    cmd.args(args);
    if let Some(c) = cwd.filter(|c| !c.is_empty() && std::path::Path::new(c).is_dir()) {
        cmd.current_dir(c);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000; // sem piscar uma janela de console
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let out = cmd.output().map_err(|e| format!("{program}: {e}"))?;
    Ok(ProcOutput {
        code: out.status.code(),
        stdout: String::from_utf8_lossy(&out.stdout).into_owned(),
        stderr: String::from_utf8_lossy(&out.stderr).into_owned(),
    })
}

#[cfg(test)]
mod tests {
    #[test]
    fn roda_e_captura() {
        let (p, a) = if cfg!(windows) {
            ("cmd", vec!["/c".to_string(), "echo oi".to_string()])
        } else {
            ("sh", vec!["-c".to_string(), "echo oi".to_string()])
        };
        let o = super::run(p, &a, None).unwrap();
        assert_eq!(o.code, Some(0));
        assert!(o.stdout.contains("oi"));
        assert!(super::run("programa-que-nao-existe-123", &[], None).is_err());
    }
}
