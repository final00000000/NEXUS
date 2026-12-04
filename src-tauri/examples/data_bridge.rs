//! Local stdin/stdout integration bridge; never built or registered in production.
use nexus_lib::database::{models::*, repositories::TokenUsageRepository, Database};
use nexus_lib::execution::{
    types::{RuntimeEvent, RuntimeEventKind},
    EventSink,
};
use serde_json::{json, Value};
use std::{
    io::{self, BufRead, Write},
    path::PathBuf,
};

fn output(value: Value) {
    // A complete line is atomic with respect to worker-thread event writes.
    let mut stdout = io::stdout().lock();
    writeln!(stdout, "{value}").expect("bridge output");
    stdout.flush().expect("flush bridge output");
}

fn main() {
    let root = PathBuf::from(std::env::args().nth(1).expect("test directory required"));
    assert!(
        root.join(".nexus-test-harness").is_file(),
        "refusing a non-test directory"
    );
    let shared: nexus_lib::execution::SharedDatabase =
        std::sync::Arc::new(std::sync::Mutex::new(None));
    let hub = nexus_lib::execution::ProcessHub::default();
    let plans = nexus_lib::orchestration::PlanHub::default();
    let model_gate = nexus_lib::model_runtime::RuntimeGate::default();
    let scheduler = nexus_lib::automation::Scheduler::default();
    let emit: EventSink = std::sync::Arc::new(|event| output(json!({"event":event})));
    scheduler.start(
        shared.clone(),
        hub.clone(),
        plans.clone(),
        model_gate.clone(),
        emit.clone(),
    );
    for line in io::stdin().lock().lines() {
        let Ok(line) = line else { break };
        let result = (|| -> Result<Value, String> {
            let command: Value = serde_json::from_str(&line).map_err(|_| "invalid test command")?;
            let name = command["command"].as_str().ok_or("missing command")?;
            let args = &command["args"];
            if name == "plan_request" {
                {
                    let mut guard = shared.lock().map_err(|_| "test DB lock")?;
                    if guard.is_none() {
                        *guard = Some(Database::open(&root)?);
                    }
                }
                return plans.request(
                    shared.clone(),
                    hub.clone(),
                    model_gate.clone(),
                    serde_json::from_value(args["request"].clone())
                        .map_err(|_| "invalid plan request")?,
                    emit.clone(),
                );
            }
            if name == "execution_request" {
                {
                    let mut guard = shared.lock().map_err(|_| "test DB lock")?;
                    if guard.is_none() {
                        *guard = Some(Database::open(&root)?);
                    }
                }
                return hub.request(
                    shared.clone(),
                    serde_json::from_value(args["request"].clone())
                        .map_err(|_| "invalid execution request")?,
                    emit.clone(),
                );
            }
            let _control = hub.guard()?;
            let mut db = shared.lock().map_err(|_| "test DB lock")?;
            if name == "close_database" {
                if hub.active()? > 0 || plans.active() {
                    return Err("EXEC_ACTIVE".into());
                }
                *db = None;
                return Ok(Value::Null);
            }
            if name == "runtime_info" {
                return Ok(
                    json!({"mode":"desktop","platform":"windows","arch":"x86_64","appVersion":"0.1.0-test","dataPath":root,"startedAt":nexus_lib::database::now()}),
                );
            }
            if name == "recovery_request" {
                if db.is_some() {
                    return Err("database already open".into());
                }
                return Database::recovery_request(
                    &root,
                    serde_json::from_value(args["request"].clone())
                        .map_err(|_| "invalid recovery request")?,
                );
            }
            if name == "seed_test_usage" {
                *db = None;
                let conn = rusqlite::Connection::open(root.join("nexus.sqlite"))
                    .map_err(|_| "cannot open test DB")?;
                conn.pragma_update(None, "foreign_keys", true)
                    .map_err(|_| "cannot enable FKs")?;
                TokenUsageRepository::append(
                    &conn,
                    &TokenUsage {
                        id: uuid::Uuid::new_v4().to_string(),
                        model_id: args["modelId"].as_str().ok_or("missing model")?.into(),
                        task_id: None,
                        input_tokens: 100,
                        output_tokens: 50,
                        duration_ms: 1200,
                        success: true,
                        created_at: nexus_lib::database::now(),
                    },
                )?;
                return Ok(Value::Null);
            }
            if name == "seed_test_history" {
                // Fixed fixtures only, behind test-harness and the marked-directory guard.
                // No SQL/path input is accepted by the bridge or production IPC.
                if db.is_none() {
                    *db = Some(Database::open(&root)?);
                }
                *db = None;
                let mut conn = rusqlite::Connection::open(root.join("nexus.sqlite"))
                    .map_err(|_| "test history DB")?;
                conn.pragma_update(None, "foreign_keys", true)
                    .map_err(|_| "test history FK")?;
                let tx = conn.transaction().map_err(|_| "test history transaction")?;
                let stamp = "2026-12-01T00:00:00.000Z";
                for i in 0..205 {
                    let id = format!("history-{i:03}");
                    tx.execute("INSERT INTO task_runs(id,title,kind,cwd,status,created_at) VALUES(?1,?1,'command',?2,'success',?3)",rusqlite::params![id,root.to_string_lossy(),stamp]).map_err(|_| "test process history")?;
                    for kind in ["workflow", "collaboration"] {
                        let run = format!("{kind}-{id}");
                        tx.execute("INSERT INTO plan_runs(id,name,kind,nodes_json,status,created_at) VALUES(?1,?1,?2,'[]','success',?3)",rusqlite::params![run,kind,stamp]).map_err(|_| "test plan history")?;
                        tx.execute("INSERT INTO plan_steps(run_id,node_id,title,status,output,created_at) VALUES(?1,'step','Historical step','success','HISTORICAL_RESULT',?2)",rusqlite::params![run,stamp]).map_err(|_| "test step history")?;
                    }
                    tx.execute("INSERT INTO schedule_runs(id,name,scheduled_at,status,created_at) VALUES(?1,?1,?2,'success',?2)",rusqlite::params![id,stamp]).map_err(|_| "test schedule history")?;
                }
                tx.execute("INSERT INTO run_logs(run_id,content,created_at) VALUES('history-000','OLD_PROCESS_OUTPUT',?1)",[stamp]).map_err(|_| "test old output")?;
                tx.commit().map_err(|_| "test history commit")?;
                return Ok(Value::Null);
            }
            if db.is_none() {
                *db = Some(Database::open(&root)?);
            }
            let database = db.as_mut().ok_or("missing database")?;
            match name {
                "memory_request" => database.memory_request(
                    serde_json::from_value(args["request"].clone())
                        .map_err(|_| "invalid memory request")?,
                ),
                "schedule_request" => {
                    let request = serde_json::from_value(args["request"].clone())
                        .map_err(|_| "invalid schedule request")?;
                    let changed = !matches!(
                        &request,
                        nexus_lib::automation::types::ScheduleRequest::Overview
                            | nexus_lib::automation::types::ScheduleRequest::History { .. }
                    );
                    let value = database.schedule_request(request)?;
                    drop(db);
                    if changed {
                        emit(RuntimeEvent {
                            id: String::new(),
                            kind: RuntimeEventKind::Schedule,
                        });
                    }
                    Ok(value)
                }
                "model_request" => database.model_request(
                    serde_json::from_value(args["request"].clone())
                        .map_err(|_| "invalid model request")?,
                ),
                "model_call" => {
                    let input: nexus_lib::model_runtime::CallInput =
                        serde_json::from_value(args["input"].clone())
                            .map_err(|_| "invalid model call")?;
                    let prepared = database.prepare_model_call(&input)?;
                    let (_tx, rx) = tokio::sync::watch::channel(false);
                    let runtime = tokio::runtime::Builder::new_current_thread()
                        .enable_all()
                        .build()
                        .map_err(|_| "runtime failed")?;
                    let start = std::time::Instant::now();
                    let result = runtime.block_on(nexus_lib::model_runtime::transport::generate(
                        &prepared.model,
                        &prepared.options,
                        &input,
                        prepared.secret,
                        rx,
                    ));
                    let duration = start.elapsed().as_millis() as i64;
                    database.finish_model_call(&prepared.id, &result, duration)?;
                    drop(db);
                    emit(RuntimeEvent {
                        id: prepared.id.clone(),
                        kind: RuntimeEventKind::Model,
                    });
                    let value = result?;
                    Ok(
                        json!({"callId":prepared.id,"text":value.text,"inputTokens":value.input_tokens,"outputTokens":value.output_tokens,"durationMs":duration}),
                    )
                }
                "load_workspace" => serde_json::to_value(database.load_workspace()?)
                    .map_err(|_| "serialization failed".into()),
                "save_workspace" => {
                    database.save_workspace(args["snapshot"].clone())?;
                    Ok(Value::Null)
                }
                "data_request" => {
                    let request: DataRequest = serde_json::from_value(args["request"].clone())
                        .map_err(|_| "invalid typed request")?;
                    if matches!(request, DataRequest::RestoreBackup { .. })
                        && (hub.active()? > 0 || plans.active())
                    {
                        return Err("EXEC_ACTIVE".into());
                    }
                    let restoring = matches!(&request, DataRequest::RestoreBackup { .. });
                    let value = database.request(request)?;
                    drop(db);
                    if restoring {
                        emit(RuntimeEvent {
                            id: String::new(),
                            kind: RuntimeEventKind::Restored,
                        });
                    }
                    Ok(value)
                }
                _ => Err("unsupported test command".into()),
            }
        })();
        let response = match result {
            Ok(value) => json!({"ok":true,"value":value}),
            Err(error) => json!({"ok":false,"error":error}),
        };
        output(response);
    }
    hub.shutdown();
    scheduler.stop();
    let _ = plans.cancel();
}
