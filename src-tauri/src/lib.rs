//! Backend do ORCH (Tauri 2).
//!
//! Aqui ficam só os "comandos" que a interface chama (invoke). A lógica mora no crate
//! `orch-core`: armazenamento em ~/.orch/ (passo 1) e terminais/PTY + detecção de agentes (passo 2).

use orch_core::agents;
use orch_core::files::{self, FileInfo};
use orch_core::power::KeepAwake;
use orch_core::proc::{self, ProcOutput};
use orch_core::project;
use orch_core::pty::{PtyError, PtyManager, SpawnOptions};
use orch_core::storage::{Storage, StorageError};
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{Manager, RunEvent, State};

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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let root = Storage::default_root()?;
            app.manage(Storage::new(root));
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
            project_sync_instructions,
            project_read_block,
            project_export_role,
            project_scan_roles,
            read_theme_dir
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
