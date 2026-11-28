//! Local stdin/stdout integration bridge; never built or registered in production.
use nexus_lib::database::{models::*, repositories::TokenUsageRepository, Database};
use serde_json::{json, Value};
use std::{
    io::{self, BufRead, Write},
    path::PathBuf,
};

fn main() {
    let root = PathBuf::from(std::env::args().nth(1).expect("test directory required"));
    assert!(
        root.join(".nexus-test-harness").is_file(),
        "refusing a non-test directory"
    );
    let mut db: Option<Database> = None;
    for line in io::stdin().lock().lines() {
        let Ok(line) = line else { break };
        let result = (|| -> Result<Value, String> {
            let command: Value = serde_json::from_str(&line).map_err(|_| "invalid test command")?;
            let name = command["command"].as_str().ok_or("missing command")?;
            let args = &command["args"];
            if name == "close_database" {
                db = None;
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
                db = None;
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
            if db.is_none() {
                db = Some(Database::open(&root)?);
            }
            let database = db.as_mut().ok_or("missing database")?;
            match name {
                "load_workspace" => serde_json::to_value(database.load_workspace()?)
                    .map_err(|_| "serialization failed".into()),
                "save_workspace" => {
                    database.save_workspace(args["snapshot"].clone())?;
                    Ok(Value::Null)
                }
                "data_request" => database.request(
                    serde_json::from_value(args["request"].clone())
                        .map_err(|_| "invalid typed request")?,
                ),
                _ => Err("unsupported test command".into()),
            }
        })();
        let output = match result {
            Ok(value) => json!({"ok":true,"value":value}),
            Err(error) => json!({"ok":false,"error":error}),
        };
        println!("{output}");
        io::stdout().flush().expect("flush bridge output");
    }
}
