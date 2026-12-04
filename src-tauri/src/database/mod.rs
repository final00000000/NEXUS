mod automation;
mod backups;
mod execution;
pub mod history;
mod knowledge;
mod migrations;
mod model_runtime;
pub mod models;
mod orchestration;
mod recovery;
pub mod repositories;
#[cfg(test)]
mod tests;
mod workspace;

use models::*;
use repositories::*;
use rusqlite::{Connection, TransactionBehavior};
use serde_json::{json, Value};
use std::{
    fs::{self, File},
    path::{Path, PathBuf},
    time::Duration,
};
pub type Result<T> = std::result::Result<T, String>;
pub fn now() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}
pub fn db_error(error: rusqlite::Error) -> String {
    match error {
        rusqlite::Error::SqliteFailure(code, _) => match code.code {
            rusqlite::ErrorCode::ConstraintViolation => {
                "CONSTRAINT: 操作违反数据关系或校验约束；请先解除关联，并检查字段。".into()
            }
            rusqlite::ErrorCode::DatabaseBusy | rusqlite::ErrorCode::DatabaseLocked => {
                "BUSY: 数据库正在使用，请稍后重试。".into()
            }
            rusqlite::ErrorCode::DatabaseCorrupt | rusqlite::ErrorCode::NotADatabase => {
                "CORRUPT: 数据库损坏，原文件已保留。请恢复经过校验的备份。".into()
            }
            rusqlite::ErrorCode::DiskFull => "DISK_FULL: 磁盘空间不足，事务未完成。".into(),
            _ => "DATABASE: 数据库操作失败，未报告成功。请检查目录权限和磁盘。".into(),
        },
        _ => "DATABASE: 数据读取或结构异常，已停止该操作。".into(),
    }
}
pub fn integrity(conn: &Connection) -> Result<()> {
    let mut statement = conn.prepare("PRAGMA integrity_check").map_err(db_error)?;
    let checks = statement
        .query_map([], |r| r.get::<_, String>(0))
        .map_err(db_error)?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(db_error)?;
    if checks != ["ok"] {
        return Err("INTEGRITY: SQLite 完整性检查失败，禁止使用此文件恢复。".into());
    }
    let mut foreign = conn.prepare("PRAGMA foreign_key_check").map_err(db_error)?;
    if foreign
        .query([])
        .map_err(db_error)?
        .next()
        .map_err(db_error)?
        .is_some()
    {
        return Err("INTEGRITY: 外键关系损坏。".into());
    }
    Ok(())
}
pub struct Database {
    conn: Connection,
    root: PathBuf,
    _lock: File,
    warning: Option<String>,
    backup_warning: Option<String>,
    backup_cache: backups::BackupCache,
    unusable: bool,
}
fn directory_lock(root: &Path) -> Result<File> {
    fs::create_dir_all(root).map_err(|_| "DATA_PATH: 无法创建应用数据目录。")?;
    let lock = fs::OpenOptions::new()
        .create(true)
        .truncate(false)
        .read(true)
        .write(true)
        .open(root.join("database.lock"))
        .map_err(|_| "DATA_LOCK: 无法打开数据库锁。")?;
    lock.try_lock()
        .map_err(|_| "DATA_LOCK: 另一个 NEXUS 实例正在使用数据中心，请先关闭它。")?;
    Ok(lock)
}
impl Database {
    pub fn recovery_request(root: &Path, request: RecoveryRequest) -> Result<Value> {
        match request {
            RecoveryRequest::List => Ok(json!(backups::list(root)?)),
            RecoveryRequest::Restore { id, confirmation } => {
                recovery::restore(root, &id, &confirmation)?;
                Ok(json!({"restored":true}))
            }
        }
    }
    pub fn open(root: &Path) -> Result<Self> {
        let lock = directory_lock(root)?;
        if root.join("recovery.pending").exists() {
            return Err(
                "RECOVERY_PENDING: 上次恢复未完成，原文件已保留，请从恢复面板重新选择备份。".into(),
            );
        }
        let path = root.join("nexus.sqlite");
        if !path.exists() && root.join("backups").exists() && !backups::list(root)?.is_empty() {
            return Err(
                "DATABASE_MISSING: 主数据库缺失但发现备份；请选择恢复，禁止自动建立空库。".into(),
            );
        }
        if path
            .symlink_metadata()
            .is_ok_and(|m| m.file_type().is_symlink())
        {
            return Err("DATA_PATH: 数据库不允许使用链接文件。".into());
        }
        let mut conn = Connection::open(&path).map_err(db_error)?;
        conn.busy_timeout(Duration::from_secs(5))
            .map_err(db_error)?;
        conn.pragma_update(None, "foreign_keys", true)
            .map_err(db_error)?;
        conn.pragma_update(None, "trusted_schema", false)
            .map_err(db_error)?;
        integrity(&conn)?;
        let version = migrations::verify(&conn)?;
        if version > 0 && version < migrations::VERSION {
            backups::create(&conn, root, "pre-migration")?;
        }
        migrations::migrate(&mut conn)?;
        model_runtime::ModelRuntimeRepository::interrupted(&conn)?;
        execution::ExecutionRepository::interrupted(&conn)?;
        orchestration::PlanRepository::interrupted(&conn)?;
        automation::ScheduleRepository::interrupted(&conn)?;
        conn.pragma_update(None, "journal_mode", "WAL")
            .map_err(db_error)?;
        conn.pragma_update(None, "synchronous", "FULL")
            .map_err(db_error)?;
        let warning = workspace::initialize(&mut conn, root)?;
        let mut database = Self {
            conn,
            root: root.to_owned(),
            _lock: lock,
            warning,
            backup_warning: None,
            backup_cache: backups::BackupCache::default(),
            unusable: false,
        };
        database.auto_backup();
        Ok(database)
    }
    pub fn load_workspace(&self) -> Result<crate::storage::LoadResult> {
        self.ensure_usable()?;
        Ok(crate::storage::LoadResult {
            snapshot: workspace::load(&self.conn)?,
            warning: self.current_warning(),
        })
    }
    pub fn save_workspace(&mut self, snapshot: Value) -> Result<()> {
        self.ensure_usable()?;
        workspace::save(&mut self.conn, &snapshot)?;
        self.auto_backup();
        Ok(())
    }
    fn auto_backup(&mut self) {
        let attempt: Result<()> = (|| {
            if SettingsRepository::get(&self.conn, "autoBackup")? == Some(json!(false)) {
                return Ok(());
            }
            if workspace::load(&self.conn)?.is_none() {
                return Ok(());
            }
            let today = chrono::Utc::now().format("%Y%m%d").to_string();
            self.backup_cache
                .ensure_daily(&self.conn, &self.root, &today)
        })();
        self.backup_warning = attempt.err().map(|error| format!("自动备份失败：{error}"));
    }
    fn current_warning(&self) -> Option<String> {
        let warnings: Vec<_> = self
            .warning
            .iter()
            .chain(self.backup_warning.iter())
            .cloned()
            .collect();
        (!warnings.is_empty()).then(|| warnings.join("\n"))
    }
    pub fn info(&self) -> Result<DatabaseInfo> {
        self.ensure_usable()?;
        Ok(DatabaseInfo {
            schema_version: migrations::verify(&self.conn)?,
            sqlite_version: rusqlite::version().into(),
            path: self
                .root
                .join("nexus.sqlite")
                .to_string_lossy()
                .into_owned(),
            integrity: "ok".into(),
            auto_backup: SettingsRepository::get(&self.conn, "autoBackup")? != Some(json!(false)),
            last_backup: self.backup_cache.last_validated.clone(),
            warning: self.current_warning(),
        })
    }
    pub fn overview(&self, days: u32) -> Result<DataOverview> {
        Ok(DataOverview {
            models: ModelRepository::list(&self.conn)?,
            agents: AgentRepository::list(&self.conn)?,
            conversations: ConversationRepository::list(&self.conn)?,
            analytics: TokenUsageRepository::summary(&self.conn, days)?,
            database: self.info()?,
        })
    }
    pub fn request(&mut self, request: DataRequest) -> Result<Value> {
        self.ensure_usable()?;
        match request {
            DataRequest::Overview { days } => serde_json::to_value(self.overview(days)?)
                .map_err(|_| "SERIALIZE: 数据映射失败。".into()),
            DataRequest::ListBackups => {
                let items = backups::list(&self.root)?;
                self.backup_cache.refresh(&items);
                Ok(json!(items))
            }
            DataRequest::CreateBackup => {
                let item = backups::create(&self.conn, &self.root, "manual")?;
                self.backup_cache.observe(&item);
                Ok(json!(item))
            }
            DataRequest::RestoreBackup { id, confirmation } => {
                self.backup_cache = backups::BackupCache::default();
                if let Err(error) = backups::restore(&mut self.conn, &self.root, &id, &confirmation)
                {
                    if error.starts_with("RESTORE_ROLLBACK") {
                        self.unusable = true;
                    }
                    return Err(error);
                }
                self.warning = None;
                self.backup_warning = None;
                model_runtime::ModelRuntimeRepository::interrupted(&self.conn)?;
                execution::ExecutionRepository::interrupted(&self.conn)?;
                orchestration::PlanRepository::interrupted(&self.conn)?;
                Ok(json!({"restored":true}))
            }
            DataRequest::CheckIntegrity => {
                integrity(&self.conn)?;
                migrations::verify(&self.conn)?;
                workspace::load(&self.conn)?;
                Ok(json!({"integrity":"ok"}))
            }
            DataRequest::ListMessages { conversation_id } => Ok(json!(MessageRepository::list(
                &self.conn,
                &conversation_id
            )?)),
            DataRequest::ListTaskLogs { task_id } => {
                Ok(json!(TaskLogRepository::list(&self.conn, &task_id)?))
            }
            mutation => {
                let tx = self
                    .conn
                    .transaction_with_behavior(TransactionBehavior::Immediate)
                    .map_err(db_error)?;
                let result = match mutation {
                    DataRequest::SaveModel(input) => json!(ModelRepository::save(&tx, &input)?),
                    DataRequest::DeleteModel { id, version } => {
                        ModelRepository::delete(&tx, &id, version)?;
                        Value::Null
                    }
                    DataRequest::SaveAgent(input) => json!(AgentRepository::save(&tx, &input)?),
                    DataRequest::DeleteAgent { id, version } => {
                        AgentRepository::delete(&tx, &id, version)?;
                        Value::Null
                    }
                    DataRequest::SaveConversation(input) => {
                        json!(ConversationRepository::save(&tx, &input)?)
                    }
                    DataRequest::DeleteConversation { id, version } => {
                        ConversationRepository::delete(&tx, &id, version)?;
                        Value::Null
                    }
                    DataRequest::AddMessage(input) => {
                        json!(MessageRepository::append(&tx, &input)?)
                    }
                    DataRequest::DeleteMessage { id } => {
                        MessageRepository::delete(&tx, &id)?;
                        Value::Null
                    }
                    DataRequest::UpdateMessage { id, content } => {
                        MessageRepository::update(&tx, &id, &content)?;
                        Value::Null
                    }
                    DataRequest::SetAutoBackup { enabled } => {
                        SettingsRepository::set(&tx, "autoBackup", &json!(enabled))?;
                        Value::Null
                    }
                    _ => return Err("REQUEST: 操作不受支持。".into()),
                };
                tx.commit().map_err(db_error)?;
                self.auto_backup();
                Ok(result)
            }
        }
    }
    fn ensure_usable(&self) -> Result<()> {
        if self.unusable {
            Err("RECOVERY_REQUIRED: 恢复失败后已停止数据访问，请重启并使用恢复面板。".into())
        } else {
            Ok(())
        }
    }
}
