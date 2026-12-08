//! Backend do ORCH (Tauri 2).
//!
//! Aqui ficam só os "comandos" que a interface chama (invoke). A lógica mora no crate
//! `orch-core`: armazenamento em ~/.orch/ (passo 1) e terminais/PTY + detecção de agentes (passo 2).

use orch_core::agents;
use orch_core::bridge::{self, Handler, Response};
use orch_core::skills;
use orch_core::files::{self, FileInfo};
use orch_core::power::KeepAwake;
use orch_core::proc::{self, ProcOutput};
use orch_core::project;
use orch_core::pty::{PtyError, PtyManager, SpawnOptions};
use orch_core::storage::{Storage, StorageError};
use tauri::ipc::{Channel, InvokeResponseBody};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU16, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, mpsc};
use std::time::Duration;
use tauri::{Emitter, Manager, RunEvent, State};

#[tauri::command]
fn storage_read(store: State<'_, Storage>, path: String) -> Result<Option<String>, StorageError> {
    store.read(&path)
}

#[tauri::command]
fn storage_write(store: State<'_, Storage>, path: String, contents: String) -> Result<(), StorageError> {
    store.write(&path, &contents)
}

#[tauri::command]
fn storage_remove(store: State<'_, Storage>, path: String) -> Result<(), StorageError> {
    store.remove(&path)
}

#[tauri::command]
fn storage_root(store: State<'_, Storage>) -> String {
    store.root().display().to_string()
}

/// Grava uma imagem em ~/.orch (base64 vindo da área de transferência). Devolve o caminho absoluto.
#[tauri::command]
fn storage_write_bytes(store: State<'_, Storage>, path: String, base64: String) -> Result<String, String> {
    let bytes = files::decode_base64(&base64)?;
    let p = store.write_bytes(&path, &bytes).map_err(|e| e.to_string())?;
    Ok(p.display().to_string())
}

// ---------- arquivos escolhidos pelo usuário ----------

#[tauri::command]
fn fs_stat(paths: Vec<String>) -> Vec<FileInfo> {
    paths.iter().map(|p| files::stat(p)).collect()
}

#[tauri::command]
fn fs_read_text(path: String) -> Result<Option<String>, String> {
    files::read_text(&path)
}

#[tauri::command]
fn fs_write_text(path: String, contents: String) -> Result<(), String> {
    files::write_text(&path, &contents)
}

#[tauri::command]
async fn fs_list(dir: String) -> Result<Vec<files::Entry>, String> {
    tauri::async_runtime::spawn_blocking(move || files::list_dir(&dir)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
fn fs_op(op: String, path: String, to: Option<String>) -> Result<(), String> {
    files::file_op(&op, &path, to.as_deref())
}

#[tauri::command]
async fn fs_search(root: String, query: String, content: bool) -> Result<Vec<(String, u32, String)>, String> {
    tauri::async_runtime::spawn_blocking(move || files::search(&root, &query, content, 200)).await.map_err(|e| e.to_string())
}

#[tauri::command]
fn fs_write_export(path: String, base64: String) -> Result<(), String> {
    files::write_export(&path, &files::decode_base64(&base64)?)
}

/// Libera um arquivo (ou pasta) escolhido pelo usuário para o WebView exibir (imagem, vídeo, PDF).
/// Por padrão o protocolo de assets só enxerga ~/.orch.
#[tauri::command]
fn asset_allow(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let scope = app.asset_protocol_scope();
    let p = std::path::Path::new(&path);
    if p.is_dir() { scope.allow_directory(p, true) } else { scope.allow_file(p) }.map_err(|e| e.to_string())
}

// ---------- terminais ----------

/// Abre um terminal. A saída vai em bytes crus por `on_data` (sem JSON, para ser barato);
/// quando o processo termina, `on_exit` recebe o código de saída.
#[tauri::command]
fn pty_spawn(
    pty: State<'_, PtyManager>,
    id: String,
    opts: SpawnOptions,
    on_data: Channel<InvokeResponseBody>,
    on_exit: Channel<Option<u32>>,
) -> Result<Option<u32>, PtyError> {
    pty.spawn(
        &id,
        opts,
        move |bytes| {
            let _ = on_data.send(InvokeResponseBody::Raw(bytes));
        },
        move |code| {
            let _ = on_exit.send(code);
        },
    )
}

#[tauri::command]
fn pty_write(pty: State<'_, PtyManager>, id: String, data: String) -> Result<(), PtyError> {
    pty.write(&id, data.as_bytes())
}

#[tauri::command]
fn pty_resize(pty: State<'_, PtyManager>, id: String, cols: u16, rows: u16) -> Result<(), PtyError> {
    pty.resize(&id, cols, rows)
}

#[tauri::command]
fn pty_kill(pty: State<'_, PtyManager>, id: String) -> Result<(), PtyError> {
    pty.kill(&id)
}

/// A interface acabou de (re)carregar: nenhum terminal antigo tem mais dono, então encerra todos.
#[tauri::command]
fn pty_reset(pty: State<'_, PtyManager>) {
    pty.kill_all();
}

#[tauri::command]
fn agents_detect(commands: Vec<String>) -> Vec<(String, Option<String>)> {
    agents::detect(&commands)
}

#[tauri::command]
fn default_shell() -> String {
    agents::default_shell()
}

// ---------- sistema ----------

#[tauri::command]
fn keep_awake(state: State<'_, KeepAwake>, on: bool) -> Result<bool, String> {
    state.set(on)?;
    Ok(state.is_on())
}

/// Roda um comando curto e devolve a saída (tmux kill-session, scp…). Roda fora da thread
/// principal para não travar a janela.
#[tauri::command]
async fn proc_run(program: String, args: Vec<String>, cwd: Option<String>) -> Result<ProcOutput, String> {
    tauri::async_runtime::spawn_blocking(move || proc::run(&program, &args, cwd.as_deref()))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn proc_run_stdin(program: String, args: Vec<String>, cwd: Option<String>, stdin: String) -> Result<ProcOutput, String> {
    tauri::async_runtime::spawn_blocking(move || proc::run_stdin(&program, &args, cwd.as_deref(), Some(&stdin)))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
fn proc_spawn(program: String, args: Vec<String>, cwd: Option<String>) -> Result<u32, String> {
    proc::spawn_detached(&program, &args, cwd.as_deref())
}

// ---------- arquivos do projeto ----------

#[tauri::command]
fn project_sync_instructions(dir: String, content: String) -> Result<Vec<String>, String> {
    project::sync_instructions(&dir, &content)
}

#[tauri::command]
fn project_read_block(dir: String) -> Option<String> {
    project::read_block(&dir)
}

#[tauri::command]
fn project_export_role(dir: String, name: String, json: String) -> Result<String, String> {
    project::export_role(&dir, &name, &json)
}

#[tauri::command]
fn project_scan_roles(dir: String) -> Result<Vec<(String, String)>, String> {
    project::scan_roles(&dir)
}

#[tauri::command]
fn read_theme_dir(dir: String) -> Result<Vec<(String, String)>, String> {
    project::read_theme_dir(&dir)
}

// ---------- ORCH Bridge (CLI `orch` → app) ----------

/// Pedidos do CLI esperando a interface responder.
#[derive(Default)]
struct Pending {
    next: AtomicU64,
    waiting: Mutex<HashMap<u64, mpsc::Sender<(u16, String)>>>,
}

struct BridgeState {
    secret: Vec<u8>,
    port: Arc<AtomicU16>,
    root: std::path::PathBuf,
    cli: Option<std::path::PathBuf>,
    pending: Arc<Pending>,
}

#[derive(Clone, serde::Serialize)]
struct BridgeEvent {
    id: u64,
    node: String,
    argv: Vec<String>,
    stdin: Option<String>,
}

fn start_bridge(app: &tauri::AppHandle, root: std::path::PathBuf) -> Result<BridgeState, String> {
    let secret = bridge::load_or_create_secret(&root).map_err(|e| e.to_string())?;
    let pending = Arc::new(Pending::default());
    let (app2, pend2) = (app.clone(), pending.clone());
    let handler: Handler = Arc::new(move |req| {
        let id = pend2.next.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = mpsc::channel();
        pend2.waiting.lock().unwrap().insert(id, tx);
        let ev = BridgeEvent { id, node: req.node, argv: req.body.argv, stdin: req.body.stdin };
        if app2.emit("orch://bridge", ev).is_err() {
            pend2.waiting.lock().unwrap().remove(&id);
            return Response::error(503, "interface indisponível");
        }
        let secs = req.body.timeout.unwrap_or(30).clamp(5, 900);
        match rx.recv_timeout(Duration::from_secs(secs)) {
            Ok((status, body)) => Response { status, body },
            Err(_) => {
                pend2.waiting.lock().unwrap().remove(&id);
                Response::error(504, "o ORCH não respondeu a tempo")
            }
        }
    });
    let port = bridge::serve(root.clone(), secret.clone(), handler).map_err(|e| e.to_string())?;
    let cli = std::env::current_exe().ok().and_then(|exe| skills::install_cli(&root, &exe).ok().flatten());
    Ok(BridgeState { secret, port, root, cli, pending })
}

#[tauri::command]
fn bridge_respond(state: State<'_, BridgeState>, id: u64, status: u16, body: String) {
    if let Some(tx) = state.pending.waiting.lock().unwrap().remove(&id) {
        let _ = tx.send((status, body));
    }
}

/// Variáveis de ambiente que ligam um terminal à ponte (token, porta e o CLI no PATH).
#[tauri::command]
fn bridge_env(state: State<'_, BridgeState>, node: String) -> Vec<(String, String)> {
    let mut env = vec![
        ("ORCH_TOKEN".to_string(), bridge::token(&state.secret, &node)),
        ("ORCH_BRIDGE".to_string(), format!("http://127.0.0.1:{}", state.port.load(Ordering::Relaxed))),
        ("ORCH_HOME".to_string(), state.root.display().to_string()),
    ];
    if let Some(dir) = state.cli.as_ref().and_then(|p| p.parent()) {
        env.push(("PATH".to_string(), skills::path_with(dir)));
    }
    env
}

#[tauri::command]
fn bridge_status(state: State<'_, BridgeState>) -> (u16, Option<String>) {
    (state.port.load(Ordering::Relaxed), state.cli.as_ref().map(|p| p.display().to_string()))
}

/// Grava a skill do ORCH nos agentes instalados (~/.claude, ~/.codex). Devolve o que foi gravado.
#[tauri::command]
fn skills_install(name: String, content: String) -> Result<Vec<String>, String> {
    let home = skills::agent_home().ok_or("sem pasta home")?;
    let out = skills::install_skill(&home, &name, &content).map_err(|e| e.to_string())?;
    Ok(out.iter().map(|p| p.display().to_string()).collect())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        // HTTP só para a loja de skills (skills.sh); o escopo está em capabilities/default.json.
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let root = Storage::default_root()?;
            app.manage(Storage::new(root.clone()));
            match start_bridge(app.handle(), root) {
                Ok(b) => {
                    app.manage(b);
                }
                Err(e) => eprintln!("ORCH Bridge não subiu: {e}"),
            }
            app.manage(PtyManager::new());
            app.manage(KeepAwake::default());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            storage_read,
            storage_write,
            storage_remove,
            storage_root,
            storage_write_bytes,
            fs_stat,
            fs_read_text,
            fs_write_text,
            fs_write_export,
            fs_list,
            fs_op,
            fs_search,
            asset_allow,
            pty_spawn,
            pty_write,
            pty_resize,
            pty_kill,
            pty_reset,
            agents_detect,
            default_shell,
            keep_awake,
            proc_run,
            proc_run_stdin,
            proc_spawn,
            project_sync_instructions,
            project_read_block,
            project_export_role,
            project_scan_roles,
            read_theme_dir,
            bridge_respond,
            bridge_env,
            bridge_status,
            skills_install
        ])
        .build(tauri::generate_context!())
        .expect("erro ao iniciar o ORCH")
        .run(|app, event| {
            // Ao fechar o ORCH, nenhum processo de terminal fica órfão.
            if let RunEvent::Exit = event {
                app.state::<PtyManager>().kill_all();
                let _ = app.state::<KeepAwake>().set(false);
            }
        });
}
