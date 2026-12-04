use super::{db_error, Result};
use rusqlite::{Connection, OptionalExtension, TransactionBehavior};
use sha2::{Digest, Sha256};

pub const VERSION: i64 = 6;
const V1: &str = include_str!("../../migrations/001_core.sql");
const V2: &str = include_str!("../../migrations/002_indexes.sql");
const V3: &str = include_str!("../../migrations/003_model_runtime.sql");
const V4: &str = include_str!("../../migrations/004_execution.sql");
const V5: &str = include_str!("../../migrations/005_collaboration.sql");
const V6: &str = include_str!("../../migrations/006_memory_automation.sql");
pub fn verify(conn: &Connection) -> Result<i64> {
    let version: i64 = conn
        .pragma_query_value(None, "user_version", |r| r.get(0))
        .map_err(db_error)?;
    if !(0..=VERSION).contains(&version) {
        return Err("SCHEMA_VERSION: 数据库来自更新版本，禁止降级覆盖。".into());
    }
    if version == 0 {
        let tables: i64 = conn.query_row("SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'", [], |r|r.get(0)).map_err(db_error)?;
        if tables != 0 {
            return Err("SCHEMA_UNKNOWN: 未识别的数据库，不会初始化覆盖。".into());
        }
    }
    for (index, sql) in [V1, V2, V3, V4, V5, V6]
        .iter()
        .enumerate()
        .take(version as usize)
    {
        let stored: Option<String> = conn
            .query_row(
                "SELECT checksum FROM schema_migrations WHERE version=?1",
                [(index + 1) as i64],
                |r| r.get(0),
            )
            .optional()
            .map_err(db_error)?;
        if stored.as_deref() != Some(&checksum(sql)) {
            return Err("MIGRATION_CHECKSUM: 迁移历史不匹配，已停止。".into());
        }
    }
    if version > 0 {
        let reference = Connection::open_in_memory().map_err(db_error)?;
        for sql in [V1, V2, V3, V4, V5, V6].iter().take(version as usize) {
            reference.execute_batch(sql).map_err(db_error)?;
        }
        if schema(conn)? != schema(&reference)? {
            return Err("SCHEMA_CHANGED: 数据库结构与迁移记录不一致，已停止访问。".into());
        }
    }
    Ok(version)
}
fn schema(conn: &Connection) -> Result<Vec<String>> {
    conn.prepare("SELECT type||':'||name||':'||COALESCE(sql,'') FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name").map_err(db_error)?
        .query_map([], |r| r.get(0)).map_err(db_error)?.collect::<rusqlite::Result<_>>().map_err(db_error)
}
fn checksum(sql: &str) -> String {
    Sha256::digest(sql.replace("\r\n", "\n").as_bytes())
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}
pub fn migrate(conn: &mut Connection) -> Result<()> {
    let version = verify(conn)?;
    for (index, sql) in [V1, V2, V3, V4, V5, V6]
        .iter()
        .enumerate()
        .skip(version as usize)
    {
        let tx = conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(db_error)?;
        tx.execute_batch(sql).map_err(db_error)?;
        tx.execute(
            "INSERT INTO schema_migrations(version,checksum,applied_at) VALUES(?1,?2,?3)",
            rusqlite::params![(index + 1) as i64, checksum(sql), super::now()],
        )
        .map_err(db_error)?;
        tx.pragma_update(None, "user_version", (index + 1) as i64)
            .map_err(db_error)?;
        tx.commit().map_err(db_error)?;
    }
    Ok(())
}

#[cfg(test)]
pub fn create_v1(conn: &mut Connection) {
    conn.execute_batch(V1).unwrap();
    conn.execute(
        "INSERT INTO schema_migrations VALUES(1,?1,?2)",
        rusqlite::params![checksum(V1), super::now()],
    )
    .unwrap();
    conn.pragma_update(None, "user_version", 1).unwrap();
}

#[cfg(test)]
pub fn create_at(conn: &mut Connection, version: usize) {
    for (index, sql) in [V1, V2, V3, V4, V5, V6].iter().enumerate().take(version) {
        conn.execute_batch(sql).unwrap();
        conn.execute(
            "INSERT INTO schema_migrations VALUES(?1,?2,?3)",
            rusqlite::params![(index + 1) as i64, checksum(sql), super::now()],
        )
        .unwrap();
    }
    conn.pragma_update(None, "user_version", version as i64)
        .unwrap();
}

#[cfg(test)]
pub fn create_v2(conn: &mut Connection) {
    create_v1(conn);
    conn.execute_batch(V2).unwrap();
    conn.execute(
        "INSERT INTO schema_migrations VALUES(2,?1,?2)",
        rusqlite::params![checksum(V2), super::now()],
    )
    .unwrap();
    conn.pragma_update(None, "user_version", 2).unwrap();
}
