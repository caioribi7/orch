//! Núcleo do ORCH: lógica de backend que não depende do Tauri.
//! Assim ela pode ser testada com `cargo test -p orch-core` e reaproveitada
//! pelo ORCH Server (headless) no passo 8.

pub mod agents;
pub mod bridge;
pub mod files;
pub mod power;
pub mod proc;
pub mod project;
pub mod pty;
pub mod skills;
pub mod storage;
