mod storage;

use serde::Serialize;
use std::sync::Mutex;
use tauri::{Manager, State};

struct AppState {
    storage_lock: Mutex<()>,
    started_at: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RuntimeInfo {
    mode: &'static str,
    platform: &'static str,
    arch: &'static str,
    app_version: String,
    data_path: String,
    started_at: String,
}

fn data_directory(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|_| "无法定位应用数据目录。".to_owned())
}

#[tauri::command]
fn runtime_info(app: tauri::AppHandle, state: State<'_, AppState>) -> Result<RuntimeInfo, String> {
    Ok(RuntimeInfo {
        mode: "desktop",
        platform: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        app_version: app.package_info().version.to_string(),
        data_path: data_directory(&app)?.to_string_lossy().into_owned(),
        started_at: state.started_at.clone(),
    })
}

#[tauri::command]
fn load_workspace(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<storage::LoadResult, String> {
    let _guard = state
        .storage_lock
        .lock()
        .map_err(|_| "存储锁异常，请重启应用。")?;
    storage::load(&data_directory(&app)?)
}

#[tauri::command]
fn save_workspace(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    snapshot: serde_json::Value,
) -> Result<(), String> {
    let _guard = state
        .storage_lock
        .lock()
        .map_err(|_| "存储锁异常，请重启应用。")?;
    storage::save(&data_directory(&app)?, snapshot)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState {
            storage_lock: Mutex::new(()),
            started_at: chrono::Utc::now().to_rfc3339(),
        })
        .invoke_handler(tauri::generate_handler![
            runtime_info,
            load_workspace,
            save_workspace
        ])
        .run(tauri::generate_context!())
        .expect("NEXUS desktop runtime could not start");
}
