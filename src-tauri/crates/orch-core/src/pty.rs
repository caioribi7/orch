//! Terminais (PTY) multiplataforma: ConPTY no Windows, forkpty no Linux/macOS (via portable-pty).
//!
//! Cada sessão tem:
//! - uma thread de LEITURA, que manda a saída em blocos de até 64 KB para `on_data`;
//! - uma thread de ESPERA, que aguarda o processo sair, fecha o PTY e chama `on_exit`.
//!
//! O gerenciador não sabe nada de Tauri: quem chama decide para onde vão os bytes.

use std::collections::HashMap;
use std::io::{Read, Write};
use std::sync::{Arc, Mutex};
use std::thread;

use portable_pty::{ChildKiller, CommandBuilder, MasterPty, PtySize, native_pty_system};
use serde::{Deserialize, Serialize};

#[derive(Debug, thiserror::Error)]
pub enum PtyError {
    #[error("terminal não encontrado: {0}")]
    NotFound(String),
    #[error("falha no PTY: {0}")]
    Pty(String),
}

impl Serialize for PtyError {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&self.to_string())
    }
}

fn err(e: impl std::fmt::Display) -> PtyError {
    PtyError::Pty(e.to_string())
}

#[derive(Debug, Clone, Deserialize, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SpawnOptions {
    pub program: String,
    #[serde(default)]
    pub args: Vec<String>,
    pub cwd: Option<String>,
    #[serde(default)]
    pub env: Vec<(String, String)>,
    pub cols: u16,
    pub rows: u16,
}

struct Session {
    /// Geração: se o id for reaberto, a thread de espera do processo antigo não remove o novo.
    generation: u64,
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    killer: Box<dyn ChildKiller + Send + Sync>,
}

#[derive(Default, Clone)]
pub struct PtyManager {
    sessions: Arc<Mutex<HashMap<String, Session>>>,
    next_gen: Arc<std::sync::atomic::AtomicU64>,
}

impl PtyManager {
    pub fn new() -> Self {
        Self::default()
    }

    /// Abre um processo num PTY novo. Devolve o PID (quando o sistema informa).
    /// Se já existe um terminal com esse id (ex.: a interface recarregou e perdeu a conexão com
    /// ele), o processo antigo é encerrado e substituído.
    pub fn spawn(
        &self,
        id: &str,
        opts: SpawnOptions,
        mut on_data: impl FnMut(Vec<u8>) + Send + 'static,
        on_exit: impl FnOnce(Option<u32>) + Send + 'static,
    ) -> Result<Option<u32>, PtyError> {
        if let Some(mut old) = self.sessions.lock().unwrap().remove(id) {
            let _ = old.killer.kill();
        }
        let generation = self.next_gen.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let pair = native_pty_system()
            .openpty(PtySize { rows: opts.rows.max(2), cols: opts.cols.max(2), pixel_width: 0, pixel_height: 0 })
            .map_err(|e| err(format!("openpty: {e}")))?;

        let mut cmd = CommandBuilder::new(&opts.program);
        cmd.args(&opts.args);
        if let Some(cwd) = opts.cwd.as_deref().filter(|c| !c.is_empty() && std::path::Path::new(c).is_dir()) {
            cmd.cwd(cwd);
        }
        cmd.env("TERM", "xterm-256color");
        cmd.env("COLORTERM", "truecolor");
        cmd.env("TERM_PROGRAM", "ORCH");
        for (k, v) in &opts.env {
            cmd.env(k, v);
        }

        let mut child = pair.slave.spawn_command(cmd).map_err(|e| err(format!("spawn {}: {e}", opts.program)))?;
        drop(pair.slave); // o filho já tem a ponta escrava; manter aberta impediria o EOF
        let pid = child.process_id();
        let killer = child.clone_killer();
        let mut reader = pair.master.try_clone_reader().map_err(err)?;
        let writer = pair.master.take_writer().map_err(err)?;

        self.sessions
            .lock()
            .unwrap()
            .insert(id.into(), Session { generation, master: pair.master, writer, killer });

        let (done_tx, done_rx) = std::sync::mpsc::channel::<()>();
        thread::Builder::new()
            .name(format!("pty-read-{id}"))
            .spawn(move || {
                let mut buf = vec![0u8; 64 * 1024];
                loop {
                    match reader.read(&mut buf) {
                        Ok(0) | Err(_) => break,
                        Ok(n) => on_data(buf[..n].to_vec()),
                    }
                }
                let _ = done_tx.send(());
            })
            .map_err(err)?;

        let sessions = self.sessions.clone();
        let sid = id.to_string();
        thread::Builder::new()
            .name(format!("pty-wait-{id}"))
            .spawn(move || {
                let code = child.wait().ok().map(|s| s.exit_code());
                // Fechar o PTY faz a leitura terminar (EOF): esperamos o resto da saída chegar.
                // No Windows, depois de um kill o ConPTY às vezes segura o pipe aberto; por isso
                // esperamos no máximo 1 s e avisamos a saída de qualquer jeito.
                {
                    let mut map = sessions.lock().unwrap();
                    if map.get(&sid).is_some_and(|s| s.generation == generation) {
                        map.remove(&sid);
                    }
                }
                let _ = done_rx.recv_timeout(std::time::Duration::from_secs(1));
                on_exit(code);
            })
            .map_err(err)?;

        Ok(pid)
    }

    pub fn write(&self, id: &str, data: &[u8]) -> Result<(), PtyError> {
        let mut map = self.sessions.lock().unwrap();
        let s = map.get_mut(id).ok_or_else(|| PtyError::NotFound(id.into()))?;
        s.writer.write_all(data).map_err(err)?;
        s.writer.flush().map_err(err)
    }

    pub fn resize(&self, id: &str, cols: u16, rows: u16) -> Result<(), PtyError> {
        let map = self.sessions.lock().unwrap();
        let s = map.get(id).ok_or_else(|| PtyError::NotFound(id.into()))?;
        s.master
            .resize(PtySize { rows: rows.max(2), cols: cols.max(2), pixel_width: 0, pixel_height: 0 })
            .map_err(err)
    }

    /// Encerra o processo. `on_exit` é chamado pela thread de espera.
    pub fn kill(&self, id: &str) -> Result<(), PtyError> {
        let mut map = self.sessions.lock().unwrap();
        let s = map.get_mut(id).ok_or_else(|| PtyError::NotFound(id.into()))?;
        // No Windows o portable-pty devolve "os error 0" mesmo quando o processo morre;
        // quem confirma a saída é a thread de espera (on_exit), então ignoramos o retorno.
        let _ = s.killer.kill();
        Ok(())
    }

    pub fn is_alive(&self, id: &str) -> bool {
        self.sessions.lock().unwrap().contains_key(id)
    }

    pub fn kill_all(&self) {
        let mut map = self.sessions.lock().unwrap();
        for s in map.values_mut() {
            let _ = s.killer.kill();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc;
    use std::time::Duration;

    fn echo_opts() -> SpawnOptions {
        if cfg!(windows) {
            SpawnOptions { program: "cmd.exe".into(), args: vec!["/c".into(), "echo orch-ok".into()], cols: 80, rows: 24, ..Default::default() }
        } else {
            SpawnOptions { program: "sh".into(), args: vec!["-c".into(), "echo orch-ok".into()], cols: 80, rows: 24, ..Default::default() }
        }
    }

    /// O ConPTY (Windows) pergunta a posição do cursor (ESC[6n) ao iniciar e espera resposta.
    /// No app quem responde é o xterm.js; aqui no teste respondemos à mão.
    fn answer_cursor_query(m: &PtyManager, id: &str, out: &Arc<Mutex<Vec<u8>>>) {
        for _ in 0..100 {
            if out.lock().unwrap().windows(4).any(|w| w == b"[6n") {
                let _ = m.write(id, b"[1;1R");
                return;
            }
            if !m.is_alive(id) {
                return;
            }
            thread::sleep(Duration::from_millis(20));
        }
    }

    fn collect(m: &PtyManager, id: &str, opts: SpawnOptions) -> (String, Option<u32>) {
        let out = Arc::new(Mutex::new(Vec::new()));
        let o = out.clone();
        let (tx, rx) = mpsc::channel();
        m.spawn(id, opts, move |b| o.lock().unwrap().extend(b), move |c| tx.send(c).unwrap()).unwrap();
        answer_cursor_query(m, id, &out);
        let code = rx.recv_timeout(Duration::from_secs(20)).expect("processo não terminou");
        let text = String::from_utf8_lossy(&out.lock().unwrap()).to_string();
        (text, code)
    }

    #[test]
    fn roda_comando_e_recebe_saida_e_codigo() {
        let m = PtyManager::new();
        let (text, code) = collect(&m, "t1", echo_opts());
        assert!(text.contains("orch-ok"), "saída: {text:?}");
        assert_eq!(code, Some(0));
        assert!(!m.is_alive("t1"));
    }

    #[test]
    fn escreve_no_shell_interativo() {
        let m = PtyManager::new();
        let opts = if cfg!(windows) {
            SpawnOptions { program: "cmd.exe".into(), cols: 80, rows: 24, ..Default::default() }
        } else {
            SpawnOptions { program: "sh".into(), cols: 80, rows: 24, ..Default::default() }
        };
        let out = Arc::new(Mutex::new(Vec::new()));
        let o = out.clone();
        let (tx, rx) = mpsc::channel();
        m.spawn("t2", opts, move |b| o.lock().unwrap().extend(b), move |c| tx.send(c).unwrap()).unwrap();
        answer_cursor_query(&m, "t2", &out);
        m.resize("t2", 100, 30).unwrap();
        m.write("t2", b"echo abc-123\r").unwrap();
        // espera o eco aparecer antes de sair
        for _ in 0..100 {
            if String::from_utf8_lossy(&out.lock().unwrap()).matches("abc-123").count() >= 2 {
                break;
            }
            thread::sleep(Duration::from_millis(50));
        }
        m.write("t2", b"exit\r").unwrap();
        rx.recv_timeout(Duration::from_secs(20)).expect("shell não saiu");
        assert!(String::from_utf8_lossy(&out.lock().unwrap()).contains("abc-123"));
    }

    #[test]
    fn reabrir_mesmo_id_substitui_o_processo() {
        let m = PtyManager::new();
        assert!(matches!(m.write("nada", b"x"), Err(PtyError::NotFound(_))));
        let (tx, rx) = mpsc::channel();
        let opts = if cfg!(windows) {
            SpawnOptions { program: "cmd.exe".into(), cols: 80, rows: 24, ..Default::default() }
        } else {
            SpawnOptions { program: "sh".into(), cols: 80, rows: 24, ..Default::default() }
        };
        m.spawn("t3", opts.clone(), |_| {}, move |c| tx.send(c).unwrap()).unwrap();
        let (tx2, rx2) = mpsc::channel();
        m.spawn("t3", opts, |_| {}, move |c| tx2.send(c).unwrap()).unwrap();
        // o primeiro processo foi encerrado; o segundo continua vivo
        rx.recv_timeout(Duration::from_secs(20)).expect("o antigo não foi encerrado");
        thread::sleep(Duration::from_millis(300));
        assert!(m.is_alive("t3"));
        m.kill("t3").unwrap();
        rx2.recv_timeout(Duration::from_secs(20)).expect("kill não encerrou");
    }
}
