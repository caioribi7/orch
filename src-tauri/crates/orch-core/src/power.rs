//! "Impedir sono": mantém o computador acordado enquanto agentes trabalham.
//!
//! - Windows: `SetThreadExecutionState` numa thread dedicada (a configuração vale por thread,
//!   então a thread fica viva até desligarmos).
//! - macOS: processo `caffeinate -i`.
//! - Linux: processo `systemd-inhibit ... sleep infinity`.
//!
//! Ao desligar (ou ao fechar o ORCH), o sistema volta ao normal.

use std::sync::Mutex;

#[derive(Default)]
pub struct KeepAwake {
    inner: Mutex<Option<Guard>>,
}

enum Guard {
    #[cfg(windows)]
    Thread(std::sync::mpsc::Sender<()>),
    #[cfg(not(windows))]
    Child(std::process::Child),
}

impl KeepAwake {
    pub fn is_on(&self) -> bool {
        self.inner.lock().unwrap().is_some()
    }

    pub fn set(&self, on: bool) -> Result<(), String> {
        let mut g = self.inner.lock().unwrap();
        if on == g.is_some() {
            return Ok(());
        }
        if on {
            *g = Some(start()?);
        } else if let Some(guard) = g.take() {
            stop(guard);
        }
        Ok(())
    }
}

impl Drop for KeepAwake {
    fn drop(&mut self) {
        let _ = self.set(false);
    }
}

#[cfg(windows)]
fn start() -> Result<Guard, String> {
    use windows_sys::Win32::System::Power::{ES_CONTINUOUS, ES_SYSTEM_REQUIRED, SetThreadExecutionState};
    let (tx, rx) = std::sync::mpsc::channel::<()>();
    std::thread::Builder::new()
        .name("orch-keep-awake".into())
        .spawn(move || {
            // SAFETY: chamada simples da API do Windows, sem ponteiros.
            unsafe { SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED) };
            let _ = rx.recv(); // espera o pedido de desligar (ou o Sender ser solto)
            unsafe { SetThreadExecutionState(ES_CONTINUOUS) };
        })
        .map_err(|e| e.to_string())?;
    Ok(Guard::Thread(tx))
}

#[cfg(windows)]
fn stop(g: Guard) {
    let Guard::Thread(tx) = g;
    let _ = tx.send(());
}

#[cfg(target_os = "macos")]
fn start() -> Result<Guard, String> {
    std::process::Command::new("caffeinate")
        .arg("-i")
        .spawn()
        .map(Guard::Child)
        .map_err(|e| format!("caffeinate: {e}"))
}

#[cfg(all(unix, not(target_os = "macos")))]
fn start() -> Result<Guard, String> {
    std::process::Command::new("systemd-inhibit")
        .args(["--what=idle:sleep", "--who=ORCH", "--why=Agentes trabalhando", "sleep", "infinity"])
        .spawn()
        .map(Guard::Child)
        .map_err(|e| format!("systemd-inhibit: {e}"))
}

#[cfg(not(windows))]
fn stop(g: Guard) {
    let Guard::Child(mut c) = g;
    let _ = c.kill();
    let _ = c.wait();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn liga_e_desliga() {
        let k = KeepAwake::default();
        // Em CI Linux sem systemd o start pode falhar; o importante é não travar nem vazar.
        if k.set(true).is_ok() {
            assert!(k.is_on());
            k.set(false).unwrap();
        }
        assert!(!k.is_on());
    }
}
