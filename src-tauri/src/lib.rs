//! Backend do ORCH (Tauri 2).
//!
//! Passo 1: só a persistência em ~/.orch/. Nos próximos passos entram aqui os módulos de
//! PTY (terminais), bridge entre agentes, git, etc. — cada um no seu arquivo.

use orch_core::storage::{Storage, StorageError};
use tauri::{Manager, State};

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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let root = Storage::default_root()?;
            app.manage(Storage::new(root));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![storage_read, storage_write, storage_remove, storage_root])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o ORCH");
}
