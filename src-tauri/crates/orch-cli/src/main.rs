//! `orch` — o CLI que os agentes usam dentro dos terminais do ORCH.
//!
//! Ele é só um mensageiro: manda os argumentos para o app pela ORCH Bridge e imprime a resposta.
//! Quem entende os comandos (e aplica a regra "só alcança quem está ligado por cabo") é o app.
//!
//! Ambiente (o ORCH preenche ao abrir o terminal):
//!   ORCH_TERMINAL_ID  id do nó        ORCH_TOKEN  token deste nó
//!   ORCH_BRIDGE       http://127.0.0.1:<porta>    ORCH_HOME   pasta ~/.orch

use std::io::Read;
use std::path::PathBuf;
use std::process::ExitCode;
use std::time::{Duration, Instant};

use orch_core::bridge::{self, CallBody};

fn root() -> Option<PathBuf> {
    std::env::var_os("ORCH_HOME")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(|h| PathBuf::from(h).join(".orch")))
}

fn env_port() -> Option<u16> {
    let url = std::env::var("ORCH_BRIDGE").ok()?;
    url.rsplit(':').next()?.trim_end_matches('/').parse().ok()
}

fn file_port() -> Option<u16> {
    bridge::read_info(&root()?).map(|i| i.port)
}

/// `--wait N` muda quanto tempo esperamos pela resposta.
fn wait_secs(argv: &[String]) -> Option<u64> {
    let i = argv.iter().position(|a| a == "--wait")?;
    argv.get(i + 1)?.parse().ok()
}

fn main() -> ExitCode {
    let mut argv: Vec<String> = std::env::args().skip(1).collect();
    let json = argv.iter().any(|a| a == "--json");
    argv.retain(|a| a != "--json");

    let (Ok(node), Ok(token)) = (std::env::var("ORCH_TERMINAL_ID"), std::env::var("ORCH_TOKEN")) else {
        eprintln!("orch: este comando só funciona dentro de um terminal do ORCH (faltam ORCH_TERMINAL_ID/ORCH_TOKEN).");
        return ExitCode::from(2);
    };

    // "-" = ler o texto da entrada padrão (ex.: cat plano.md | orch notes write Plano -)
    let stdin = if argv.iter().any(|a| a == "-") {
        let mut s = String::new();
        if std::io::stdin().read_to_string(&mut s).is_err() {
            eprintln!("orch: não consegui ler a entrada padrão");
            return ExitCode::from(2);
        }
        Some(s)
    } else {
        None
    };
    let timeout = wait_secs(&argv).map_or(60, |w| w + 15).min(900);
    let body = CallBody { argv, stdin, timeout: Some(timeout) };

    // Tenta a porta do ambiente; se o app reiniciou ou o PC dormiu, a porta pode ter mudado:
    // relê ~/.orch/bridge.json por até 20 s.
    let started = Instant::now();
    let mut port = env_port().or_else(file_port);
    let res = loop {
        let attempt = match port {
            Some(p) => bridge::call(p, &node, &token, &body, Duration::from_secs(timeout + 5)),
            None => Err(std::io::Error::other("sem porta")),
        };
        match attempt {
            Ok(r) => break Ok(r),
            Err(e) if started.elapsed() < Duration::from_secs(20) && e.kind() != std::io::ErrorKind::TimedOut => {
                std::thread::sleep(Duration::from_millis(500));
                port = file_port().or(port);
            }
            Err(e) => break Err(e),
        }
    };

    let (status, text) = match res {
        Ok(r) => r,
        Err(e) => {
            eprintln!("orch: o ORCH não respondeu ({e}). O app está aberto?");
            return ExitCode::from(3);
        }
    };
    if json {
        println!("{text}");
        return if status == 200 { ExitCode::SUCCESS } else { ExitCode::FAILURE };
    }
    let v: serde_json::Value = serde_json::from_str(&text).unwrap_or_default();
    let ok = status == 200 && v["ok"].as_bool().unwrap_or(false);
    if ok {
        if let Some(t) = v["text"].as_str().filter(|t| !t.is_empty()) {
            println!("{t}");
        }
        ExitCode::SUCCESS
    } else {
        let msg = v["error"].as_str().map(str::to_string).unwrap_or_else(|| format!("erro {status}"));
        eprintln!("orch: {msg}");
        ExitCode::FAILURE
    }
}
