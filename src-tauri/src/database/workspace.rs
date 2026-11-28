use super::repositories::{SettingsRepository, TaskRepository};
use super::{db_error, now, Result};
use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde_json::{json, Value};

pub fn load(conn: &Connection) -> Result<Option<Value>> {
    let state: Option<(i64, bool)> = conn
        .query_row(
            "SELECT revision,initialized FROM workspace_meta WHERE id=1",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()
        .map_err(db_error)?;
    let Some((revision, true)) = state else {
        return Ok(None);
    };
    let workflow: String = conn
        .query_row("SELECT graph_json FROM workflows LIMIT 1", [], |r| r.get(0))
        .map_err(db_error)?;
    let activities=conn.prepare("SELECT id,kind,summary,created_at,updated_at,version FROM activities ORDER BY created_at DESC,rowid DESC LIMIT 500").map_err(db_error)?
        .query_map([],|r|Ok(json!({"id":r.get::<_,String>(0)?,"kind":r.get::<_,String>(1)?,"summary":r.get::<_,String>(2)?,"createdAt":r.get::<_,String>(3)?,"updatedAt":r.get::<_,String>(4)?,"version":r.get::<_,i64>(5)?}))).map_err(db_error)?.collect::<rusqlite::Result<Vec<_>>>().map_err(db_error)?;
    let snapshot = json!({"schemaVersion":1,"revision":revision,"workspaceName":SettingsRepository::get(conn,"workspaceName")?.ok_or("DATA_INVALID: 缺少工作区名称。")?,"preferences":SettingsRepository::get(conn,"preferences")?.ok_or("DATA_INVALID: 缺少工作区设置。")?,"tasks":TaskRepository::list(conn)?,"activities":activities,"workflow":serde_json::from_str::<Value>(&workflow).map_err(|_|"DATA_INVALID: 画布数据损坏。")?});
    crate::storage::validate(&snapshot)?;
    Ok(Some(snapshot))
}
pub fn write(conn: &Connection, snapshot: &Value) -> Result<()> {
    crate::storage::validate(snapshot)?;
    if snapshot["revision"].as_u64().unwrap_or(u64::MAX) > 9_007_199_254_740_991 {
        return Err("VALIDATION: revision 超出安全整数范围。".into());
    }
    SettingsRepository::set(conn, "workspaceName", &snapshot["workspaceName"])?;
    SettingsRepository::set(conn, "preferences", &snapshot["preferences"])?;
    let incoming = snapshot["tasks"]
        .as_array()
        .ok_or("VALIDATION: tasks 无效。")?;
    for task in TaskRepository::list(conn)? {
        if !incoming.iter().any(|t| t["id"] == task["id"]) {
            TaskRepository::delete(conn, task["id"].as_str().unwrap_or(""))?;
        }
    }
    for task in incoming {
        TaskRepository::save(conn, task)?;
    }
    conn.execute("DELETE FROM activities", [])
        .map_err(db_error)?;
    for a in snapshot["activities"]
        .as_array()
        .ok_or("VALIDATION: activities 无效。")?
        .iter()
        .rev()
    {
        conn.execute(
            "INSERT INTO activities VALUES(?1,?2,?3,?4,?5,?6)",
            params![
                a["id"].as_str(),
                a["kind"].as_str(),
                a["summary"].as_str(),
                a["createdAt"].as_str(),
                a["updatedAt"].as_str(),
                a["version"].as_i64()
            ],
        )
        .map_err(db_error)?;
    }
    let w = &snapshot["workflow"];
    conn.execute("DELETE FROM workflows", [])
        .map_err(db_error)?;
    conn.execute(
        "INSERT INTO workflows VALUES(?1,?2,?3,?4,?5,?6)",
        params![
            w["id"].as_str(),
            w["name"].as_str(),
            w.to_string(),
            w["createdAt"].as_str(),
            w["updatedAt"].as_str(),
            w["version"].as_i64()
        ],
    )
    .map_err(db_error)?;
    conn.execute("INSERT INTO workspace_meta VALUES(1,?1,1,?2,?2) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,initialized=1,updated_at=excluded.updated_at",params![snapshot["revision"].as_i64(),now()]).map_err(db_error)?;
    Ok(())
}
pub fn save(conn: &mut Connection, snapshot: &Value) -> Result<()> {
    let tx = conn
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(db_error)?;
    let previous = load(&tx)?;
    if let Some(previous) = previous {
        if snapshot["revision"].as_u64()
            != previous["revision"].as_u64().and_then(|r| r.checked_add(1))
        {
            return Err("CONFLICT: 工作区已变更，请重新载入后重试。".into());
        }
    } else if snapshot["revision"].as_u64() != Some(0) {
        return Err("CONFLICT: 首次工作区 revision 必须为 0。".into());
    }
    write(&tx, snapshot)?;
    tx.commit().map_err(db_error)
}
pub fn initialize(conn: &mut Connection, directory: &std::path::Path) -> Result<Option<String>> {
    if load(conn)?.is_some() {
        return Ok(None);
    }
    let legacy = crate::storage::load(directory)?;
    if let Some(snapshot) = legacy.snapshot {
        // The immutable import copy is completed before any legacy data enters SQLite.
        let archive = directory.join("workspace-v1.import-backup.json");
        if !archive.exists() {
            use std::io::Write;
            let mut file = std::fs::OpenOptions::new()
                .create_new(true)
                .write(true)
                .open(&archive)
                .map_err(|_| "IMPORT_BACKUP: 无法保护旧 JSON，已停止导入。")?;
            file.write_all(
                serde_json::to_string_pretty(&snapshot)
                    .map_err(|_| "IMPORT: JSON 序列化失败。")?
                    .as_bytes(),
            )
            .and_then(|_| file.sync_all())
            .map_err(|_| "IMPORT_BACKUP: 旧 JSON 备份写入失败。")?;
        }
        let protected: Value = serde_json::from_slice(
            &std::fs::read(&archive).map_err(|_| "IMPORT_BACKUP: 无法读取旧 JSON 保护副本。")?,
        )
        .map_err(|_| "IMPORT_BACKUP: 保护副本不完整，原文件保留，已停止导入。")?;
        crate::storage::validate(&protected)?;
        if protected != snapshot {
            return Err("IMPORT_BACKUP: 旧数据与保护副本不一致，已停止导入。".into());
        }
        let tx = conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(db_error)?;
        write(&tx, &snapshot)?;
        SettingsRepository::set(
            &tx,
            "legacyImport",
            &json!({"completedAt":now(),"revision":snapshot["revision"]}),
        )?;
        tx.commit().map_err(db_error)?;
        return Ok(Some(legacy.warning.unwrap_or_else(|| {
            "旧 JSON 已事务导入 SQLite，原文件和导入备份均已保留。".into()
        })));
    }
    Ok(None)
}
