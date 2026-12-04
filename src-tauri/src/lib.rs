pub mod automation;
pub mod database;
pub mod execution;
pub mod knowledge;
pub mod model_runtime;
pub mod orchestration;
mod storage;

use execution::types::{RuntimeEvent, RuntimeEventKind};
use serde::Serialize;
use std::sync::{Arc, Mutex};
use tauri::{Emitter, Manager, State};

struct AppState {
    database: execution::SharedDatabase,
    started_at: String,
    model_gate: model_runtime::RuntimeGate,
    process_hub: execution::ProcessHub,
    plan_hub: orchestration::PlanHub,
    scheduler: automation::Scheduler,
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
        let state = app.state::<AppState>();
        let _process_guard = state.process_hub.guard()?;
        if matches!(
            &request,
            database::models::DataRequest::RestoreBackup { .. }
        ) && (state.process_hub.active()? > 0 || state.plan_hub.active())
        {
            return Err("EXEC_ACTIVE: 请先停止运行中的进程再恢复数据库。".into());
        }
        let _lease = if matches!(
            &request,
            database::models::DataRequest::SaveModel(_)
                | database::models::DataRequest::DeleteModel { .. }
                | database::models::DataRequest::RestoreBackup { .. }
        ) {
            Some(state.model_gate.acquire()?)
        } else {
            None
        };
        let restoring = matches!(
            &request,
            database::models::DataRequest::RestoreBackup { .. }
        );
        let value = with_database(&app, &state, |db| db.request(request))?;
        if restoring {
            let _ = app.emit(
                "nexus-runtime",
                RuntimeEvent {
                    id: String::new(),
                    kind: RuntimeEventKind::Restored,
                },
            );
        }
        Ok(value)
    })
    .await
    .map_err(|_| "数据库任务异常退出。".to_owned())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState {
            database: Arc::new(Mutex::new(None)),
            started_at: chrono::Utc::now().to_rfc3339(),
            model_gate: model_runtime::RuntimeGate::default(),
            process_hub: execution::ProcessHub::default(),
            plan_hub: orchestration::PlanHub::default(),
            scheduler: automation::Scheduler::default(),
        })
        .setup(|app| {
            let state = app.state::<AppState>();
            let emitter = app.handle().clone();
            state.scheduler.start(
                state.database.clone(),
                state.process_hub.clone(),
                state.plan_hub.clone(),
                state.model_gate.clone(),
                Arc::new(move |event| {
                    let _ = emitter.emit("nexus-runtime", event);
                }),
            );
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            runtime_info,
            load_workspace,
            save_workspace,
            data_request,
            recovery_request,
            model_request,
            model_call,
            cancel_model_call,
            execution_request,
            plan_request,
            memory_request,
            schedule_request
        ])
        .build(tauri::generate_context!())
        .expect("NEXUS desktop runtime could not start")
        .run(|app, event| {
            if matches!(
                event,
                tauri::RunEvent::Exit | tauri::RunEvent::ExitRequested { .. }
            ) {
                app.state::<AppState>().scheduler.stop();
                app.state::<AppState>().process_hub.shutdown();
                let _ = app.state::<AppState>().plan_hub.cancel();
            }
        });
}

#[tauri::command]
async fn memory_request(
    app: tauri::AppHandle,
    request: knowledge::MemoryRequest,
) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        with_database(&app, &app.state::<AppState>(), |db| {
            db.memory_request(request)
        })
    })
    .await
    .map_err(|_| "MEMORY_WORKER".to_owned())?
}
#[tauri::command]
async fn schedule_request(
    app: tauri::AppHandle,
    request: automation::types::ScheduleRequest,
) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let _control = state.process_hub.guard()?;
        let changed = matches!(
            &request,
            automation::types::ScheduleRequest::Save(_)
                | automation::types::ScheduleRequest::Delete { .. }
        );
        let mut value = with_database(&app, &state, |db| db.schedule_request(request))?;
        if let Some(object) = value.as_object_mut() {
            object.insert(
                "error".into(),
                serde_json::json!(*state.scheduler.error.lock().map_err(|_| "SCHEDULE_LOCK")?),
            );
        }
        if changed {
            let _ = app.emit(
                "nexus-runtime",
                RuntimeEvent {
                    id: String::new(),
                    kind: RuntimeEventKind::Schedule,
                },
            );
        }
        Ok(value)
    })
    .await
    .map_err(|_| "SCHEDULE_WORKER".to_owned())?
}

#[tauri::command]
async fn plan_request(
    app: tauri::AppHandle,
    request: orchestration::types::PlanRequest,
) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        with_database(&app, &state, |_| Ok(()))?;
        let emitter = app.clone();
        state.plan_hub.request(
            state.database.clone(),
            state.process_hub.clone(),
            state.model_gate.clone(),
            request,
            Arc::new(move |event| {
                let _ = emitter.emit("nexus-runtime", event);
            }),
        )
    })
    .await
    .map_err(|_| "PLAN_WORKER".to_owned())?
}

#[tauri::command]
async fn execution_request(
    app: tauri::AppHandle,
    request: execution::types::ExecutionRequest,
) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        with_database(&app, &state, |_| Ok(()))?;
        let event_app = app.clone();
        state.process_hub.request(
            state.database.clone(),
            request,
            Arc::new(move |event| {
                let _ = event_app.emit("nexus-runtime", event);
            }),
        )
    })
    .await
    .map_err(|_| "EXEC_WORKER".to_owned())?
}

#[tauri::command]
async fn model_request(
    app: tauri::AppHandle,
    request: model_runtime::ModelRequest,
) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let _lease = if matches!(&request, model_runtime::ModelRequest::Overview) {
            None
        } else {
            Some(state.model_gate.acquire()?)
        };
        with_database(&app, &state, |db| db.model_request(request))
    })
    .await
    .map_err(|_| "MODEL_WORKER".to_owned())?
}
#[tauri::command]
fn cancel_model_call(state: State<'_, AppState>) -> Result<(), String> {
    state.model_gate.cancel()
}
#[tauri::command]
async fn model_call(
    app: tauri::AppHandle,
    input: model_runtime::CallInput,
) -> Result<model_runtime::CallResult, String> {
    let gate = app.state::<AppState>().model_gate.clone();
    let _lease = gate.acquire()?;
    let cancel = gate.cancellation()?;
    let prepare_app = app.clone();
    let (prepared, input) = tauri::async_runtime::spawn_blocking(move || {
        let prepared = with_database(&prepare_app, &prepare_app.state::<AppState>(), |db| {
            db.prepare_model_call(&input)
        })?;
        Ok::<_, String>((prepared, input))
    })
    .await
    .map_err(|_| "MODEL_WORKER")??;
    let start = std::time::Instant::now();
    let result = model_runtime::transport::generate(
        &prepared.model,
        &prepared.options,
        &input,
        prepared.secret,
        cancel,
    )
    .await;
    let duration = start.elapsed().as_millis().min(i64::MAX as u128) as i64;
    let id = prepared.id;
    tauri::async_runtime::spawn_blocking(move || {
        with_database(&app, &app.state::<AppState>(), |db| {
            db.finish_model_call(&id, &result, duration)
        })
        .map_err(|_| "MODEL_RECORD_FAILED: 调用已结束但记录保存失败，请勿直接重试以免重复计费。")?;
        let _ = app.emit(
            "nexus-runtime",
            RuntimeEvent {
                id: id.clone(),
                kind: RuntimeEventKind::Model,
            },
        );
        let generated = result?;
        Ok(model_runtime::CallResult {
            call_id: id,
            text: generated.text,
            input_tokens: generated.input_tokens,
            output_tokens: generated.output_tokens,
            duration_ms: duration,
        })
    })
    .await
    .map_err(|_| "MODEL_WORKER".to_owned())?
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
