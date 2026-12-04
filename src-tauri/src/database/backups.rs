use super::{db_error, integrity, migrations, models::BackupInfo, Result};
use rusqlite::{
    backup::{Backup, StepResult},
    Connection, OpenFlags,
};
use std::{
    fs,
    path::{Path, PathBuf},
    time::{Duration, Instant, SystemTime},
};

#[derive(PartialEq, Eq)]
struct Fingerprint {
    bytes: u64,
    modified: SystemTime,
    created: Option<SystemTime>,
}
fn fingerprint(root: &Path, id: &str) -> Result<Fingerprint> {
    let meta = fs::metadata(checked_path(root, id)?).map_err(|_| "BACKUP_IO: 无法读取备份。")?;
    Ok(Fingerprint {
        bytes: meta.len(),
        modified: meta
            .modified()
            .map_err(|_| "BACKUP_IO: 无法读取备份时间。")?,
        created: meta.created().ok(),
    })
}
struct VerifiedAuto {
    day: String,
    id: String,
    fingerprint: Fingerprint,
}
/// Session summary only. Restore and explicit list never trust this cache.
#[derive(Default)]
pub(super) struct BackupCache {
    pub last_validated: Option<String>,
    auto: Option<VerifiedAuto>,
}
impl BackupCache {
    pub fn observe(&mut self, item: &BackupInfo) {
        if item.valid
            && self
                .last_validated
                .as_ref()
                .is_none_or(|time| time < &item.created_at)
        {
            self.last_validated = Some(item.created_at.clone());
        }
    }
    pub fn refresh(&mut self, items: &[BackupInfo]) {
        self.last_validated = None;
        self.auto = None;
        for item in items {
            self.observe(item);
        }
    }
    pub fn ensure_daily(&mut self, conn: &Connection, root: &Path, day: &str) -> Result<()> {
        if self.auto.as_ref().is_some_and(|entry| {
            entry.day == day
                && fingerprint(root, &entry.id).is_ok_and(|stamp| stamp == entry.fingerprint)
        }) {
            return Ok(());
        }
        self.auto = None;
        let prefix = format!("auto_{day}T");
        for entry in fs::read_dir(directory(root)?).map_err(|_| "BACKUP_IO: 无法枚举备份。")?
        {
            let name = entry
                .map_err(|_| "BACKUP_IO: 无法读取备份条目。")?
                .file_name()
                .to_string_lossy()
                .into_owned();
            // Never open older/manual backups on the automatic-write path.
            if name.starts_with(&prefix) && name.ends_with(".sqlite") {
                let before = fingerprint(root, &name);
                if let Ok(item) = info(root, &name) {
                    if item.valid {
                        let after = fingerprint(root, &name)?;
                        if before.is_ok_and(|stamp| stamp == after) {
                            self.observe(&item);
                            self.auto = Some(VerifiedAuto {
                                day: day.into(),
                                id: name,
                                fingerprint: after,
                            });
                            return Ok(());
                        }
                    }
                }
            }
        }
        let item = create(conn, root, "auto")?;
        let stamp = fingerprint(root, &item.id)?;
        self.observe(&item);
        self.auto = Some(VerifiedAuto {
            day: day.into(),
            id: item.id,
            fingerprint: stamp,
        });
        Ok(())
    }
}

#[cfg(test)]
thread_local! { pub(super) static VALIDATIONS: std::cell::Cell<usize> = const { std::cell::Cell::new(0) }; }

pub(super) fn copy(source: &Connection, target: &mut Connection) -> Result<()> {
    copy_with_timeout(source, target, Duration::from_secs(30))
}
pub(super) fn copy_with_timeout(
    source: &Connection,
    target: &mut Connection,
    timeout: Duration,
) -> Result<()> {
    let started = Instant::now();
    let backup = Backup::new(source, target).map_err(db_error)?;
    loop {
        if started.elapsed() >= timeout {
            return Err(
                "BACKUP_TIMEOUT: 数据库备份超时，未完成操作已回滚，请检查占用后重试。".into(),
            );
        }
        match backup.step(256).map_err(db_error)? {
            StepResult::Done => return Ok(()),
            StepResult::More => std::thread::yield_now(),
            StepResult::Busy | StepResult::Locked => std::thread::sleep(Duration::from_millis(10)),
            _ => return Err("BACKUP_STEP: SQLite 返回未知备份状态。".into()),
        }
    }
}

pub fn directory(root: &Path) -> Result<PathBuf> {
    let path = root.join("backups");
    if path
        .symlink_metadata()
        .is_ok_and(|m| m.file_type().is_symlink())
    {
        return Err("BACKUP_PATH: 不允许备份目录链接。".into());
    }
    fs::create_dir_all(&path).map_err(|_| "BACKUP_IO: 无法创建备份目录。")?;
    Ok(path)
}
fn checked_path(root: &Path, id: &str) -> Result<PathBuf> {
    if id.len() > 160
        || !id.ends_with(".sqlite")
        || id.contains("..")
        || !id
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"-_.".contains(&c))
    {
        return Err("BACKUP_PATH: 备份标识无效。".into());
    }
    let path = directory(root)?.join(id);
    let meta = path
        .symlink_metadata()
        .map_err(|_| "BACKUP_MISSING: 备份不存在。")?;
    if !meta.is_file()
        || meta.file_type().is_symlink()
        || meta.len() == 0
        || meta.len() > 512 * 1024 * 1024
    {
        return Err("BACKUP_INVALID: 备份大小或文件类型无效。".into());
    }
    let base = directory(root)?
        .canonicalize()
        .map_err(|_| "BACKUP_PATH: 目录不可用。")?;
    if path
        .canonicalize()
        .map_err(|_| "BACKUP_PATH: 路径不可用。")?
        .parent()
        != Some(base.as_path())
    {
        return Err("BACKUP_PATH: 备份超出应用目录。".into());
    }
    Ok(path)
}
pub fn validated(root: &Path, id: &str) -> Result<Connection> {
    #[cfg(test)]
    VALIDATIONS.with(|count| count.set(count.get() + 1));
    let path = checked_path(root, id)?;
    let conn = Connection::open_with_flags(
        path,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
    .map_err(db_error)?;
    conn.pragma_update(None, "trusted_schema", false)
        .map_err(db_error)?;
    if migrations::verify(&conn)? == 0 {
        return Err("BACKUP_INVALID: 备份没有 NEXUS 结构。".into());
    }
    integrity(&conn)?;
    // Validate application-level workspace data as well as SQLite pages and foreign keys.
    super::workspace::load(&conn)?;
    Ok(conn)
}
pub fn create(conn: &Connection, root: &Path, kind: &str) -> Result<BackupInfo> {
    if !["manual", "auto", "pre-restore", "pre-migration"].contains(&kind) {
        return Err("BACKUP_KIND: 备份类型无效。".into());
    }
    let id = format!(
        "{}_{}_{}.sqlite",
        kind,
        chrono::Utc::now().format("%Y%m%dT%H%M%S%3fZ"),
        uuid::Uuid::new_v4()
    );
    let path = directory(root)?.join(&id);
    let temp = path.with_extension("partial");
    let mut output = Connection::open(&temp).map_err(db_error)?;
    copy(conn, &mut output)?;
    integrity(&output)?;
    drop(output);
    fs::OpenOptions::new()
        .write(true)
        .open(&temp)
        .and_then(|f| f.sync_all())
        .map_err(|_| "BACKUP_IO: 备份刷盘失败。")?;
    fs::rename(&temp, &path).map_err(|_| "BACKUP_IO: 无法完成备份文件。")?;
    let item = info(root, &id)?;
    if !item.valid {
        return Err("BACKUP_INVALID: 新备份未通过结构或数据校验。".into());
    }
    Ok(item)
}
fn info(root: &Path, id: &str) -> Result<BackupInfo> {
    let path = checked_path(root, id)?;
    let meta = fs::metadata(path).map_err(|_| "BACKUP_IO: 无法读取备份。")?;
    let time: chrono::DateTime<chrono::Utc> = meta
        .modified()
        .map_err(|_| "BACKUP_IO: 无法读取备份时间。")?
        .into();
    Ok(BackupInfo {
        id: id.into(),
        created_at: time.to_rfc3339(),
        bytes: meta.len(),
        valid: validated(root, id).is_ok(),
        kind: id.split('_').next().unwrap_or("unknown").into(),
    })
}
pub fn list(root: &Path) -> Result<Vec<BackupInfo>> {
    let mut items = vec![];
    for entry in fs::read_dir(directory(root)?).map_err(|_| "BACKUP_IO: 无法枚举备份。")? {
        let entry = entry.map_err(|_| "BACKUP_IO: 无法读取备份条目。")?;
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.ends_with(".sqlite") {
            match info(root, &name) {
                Ok(item) => items.push(item),
                Err(_) => items.push(BackupInfo {
                    id: name,
                    created_at: String::new(),
                    bytes: 0,
                    valid: false,
                    kind: "invalid".into(),
                }),
            }
        }
    }
    items.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    Ok(items)
}
pub fn restore(conn: &mut Connection, root: &Path, id: &str, confirmation: &str) -> Result<()> {
    restore_checked(conn, root, id, confirmation, || Ok(()))
}
pub(super) fn restore_checked(
    conn: &mut Connection,
    root: &Path,
    id: &str,
    confirmation: &str,
    after_copy: impl FnOnce() -> Result<()>,
) -> Result<()> {
    if confirmation != "RESTORE" {
        return Err("CONFIRMATION_REQUIRED: 需要输入 RESTORE 确认恢复。".into());
    }
    let source = validated(root, id)?;
    let mut staging = Connection::open_in_memory().map_err(db_error)?;
    copy(&source, &mut staging)?;
    migrations::migrate(&mut staging)?;
    super::automation::ScheduleRepository::pause_restored(&staging)?;
    integrity(&staging)?;
    let revision: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(revision),0) FROM workspace_meta",
            [],
            |r| r.get(0),
        )
        .map_err(db_error)?;
    let restored_revision: i64 = staging
        .query_row(
            "SELECT COALESCE(MAX(revision),0) FROM workspace_meta",
            [],
            |r| r.get(0),
        )
        .map_err(db_error)?;
    staging
        .execute(
            "UPDATE workspace_meta SET revision=?1",
            [revision
                .max(restored_revision)
                .checked_add(1)
                .filter(|v| *v <= 9_007_199_254_740_991)
                .ok_or("REVISION_LIMIT: 工作区版本超出安全范围。")?],
        )
        .map_err(db_error)?;
    // SQLite's backup transaction replaces the live database atomically; source is prevalidated.
    let protection = create(conn, root, "pre-restore")?;
    let attempt = (|| {
        copy(&staging, conn)?;
        after_copy()?;
        integrity(conn)?;
        super::workspace::load(conn)?;
        Ok(())
    })();
    if let Err(error) = attempt {
        let rollback: Result<()> = (|| {
            let previous = validated(root, &protection.id)?;
            copy(&previous, conn)?;
            integrity(conn)?;
            super::workspace::load(conn)?;
            Ok(())
        })();
        if rollback.is_err() {
            let _ = fs::write(root.join("recovery.pending"), protection.id.as_bytes());
            return Err(
                "RESTORE_ROLLBACK: 恢复及回滚失败；恢复前备份已保留，请停止写入并重启到恢复面板。"
                    .into(),
            );
        }
        return Err(error);
    }
    Ok(())
}
