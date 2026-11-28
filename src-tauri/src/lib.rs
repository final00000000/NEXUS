pub mod database;
mod storage;

use serde::Serialize;
use std::sync::Mutex;
use tauri::{Manager, State};

struct AppState {
    database: Mutex<Option<database::Database>>,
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

fn with_database<T>(
    app: &tauri::AppHandle,
    state: &AppState,
    operation: impl FnOnce(&mut database::Database) -> Result<T, String>,
) -> Result<T, String> {
    let mut guard = state
        .database
        .lock()
        .map_err(|_| "数据中心锁异常，请重启应用。")?;
    if guard.is_none() {
        *guard = Some(database::Database::open(&data_directory(app)?)?);
    }
    operation(guard.as_mut().ok_or("数据中心不可用。")?)
}

#[tauri::command]
async fn load_workspace(app: tauri::AppHandle) -> Result<storage::LoadResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        with_database(&app, &app.state::<AppState>(), |db| db.load_workspace())
    })
    .await
    .map_err(|_| "数据库任务异常退出。".to_owned())?
}

#[tauri::command]
async fn save_workspace(app: tauri::AppHandle, snapshot: serde_json::Value) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        with_database(&app, &app.state::<AppState>(), |db| {
            db.save_workspace(snapshot)
        })
    })
    .await
    .map_err(|_| "数据库任务异常退出。".to_owned())?
}

#[tauri::command]
async fn data_request(
    app: tauri::AppHandle,
    request: database::models::DataRequest,
) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        with_database(&app, &app.state::<AppState>(), |db| db.request(request))
    })
    .await
    .map_err(|_| "数据库任务异常退出。".to_owned())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState {
            database: Mutex::new(None),
            started_at: chrono::Utc::now().to_rfc3339(),
        })
        .invoke_handler(tauri::generate_handler![
            runtime_info,
            load_workspace,
            save_workspace,
            data_request,
            recovery_request
        ])
        .run(tauri::generate_context!())
        .expect("NEXUS desktop runtime could not start");
}

#[tauri::command]
async fn recovery_request(
    app: tauri::AppHandle,
    request: database::models::RecoveryRequest,
) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let guard = state.database.lock().map_err(|_| "数据中心锁异常。")?;
        if guard.is_some() {
            return Err("数据库已打开，请通过设置页面恢复。".into());
        }
        database::Database::recovery_request(&data_directory(&app)?, request)
    })
    .await
    .map_err(|_| "恢复任务异常退出。".to_owned())?
}
