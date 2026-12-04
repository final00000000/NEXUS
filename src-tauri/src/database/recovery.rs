//! Recovery while the live database cannot be opened. The directory lock excludes writers.
use super::{backups, db_error, directory_lock, integrity, migrations, Result};
use rusqlite::Connection;
use std::{fs, io::Write, path::Path};

pub fn restore(root: &Path, id: &str, confirmation: &str) -> Result<()> {
    if confirmation != "RESTORE" {
        return Err("CONFIRMATION_REQUIRED: 需要输入 RESTORE。".into());
    }
    let _lock = directory_lock(root)?;
    let source = backups::validated(root, id)?;
    let recovery_id = uuid::Uuid::new_v4().to_string();
    let staged = root.join(format!("recovery-{recovery_id}.sqlite"));
    let mut target = Connection::open(&staged).map_err(db_error)?;
    backups::copy(&source, &mut target)?;
    migrations::migrate(&mut target)?;
    super::automation::ScheduleRepository::pause_restored(&target)?;
    integrity(&target)?;
    super::workspace::load(&target)?;
    drop(target);
    fs::OpenOptions::new()
        .write(true)
        .open(&staged)
        .and_then(|f| f.sync_all())
        .map_err(|_| "RECOVERY_IO: 恢复文件刷盘失败。")?;
    let quarantine = root.join(format!("recovery-original-{recovery_id}"));
    fs::create_dir(&quarantine).map_err(|_| "RECOVERY_IO: 无法创建原文件保护目录。")?;
    // The marker prevents silent initialization after a crash between file moves.
    let mut marker = fs::File::create(root.join("recovery.pending"))
        .map_err(|_| "RECOVERY_IO: 无法记录恢复状态。")?;
    marker
        .write_all(recovery_id.as_bytes())
        .and_then(|_| marker.sync_all())
        .map_err(|_| "RECOVERY_IO: 无法同步恢复状态。")?;
    drop(marker);
    let mut moved = Vec::new();
    let attempt: Result<()> = (|| {
        for name in [
            "nexus.sqlite",
            "nexus.sqlite-wal",
            "nexus.sqlite-shm",
            "nexus.sqlite-journal",
        ] {
            let path = root.join(name);
            if path.exists() {
                let meta = path
                    .symlink_metadata()
                    .map_err(|_| "RECOVERY_IO: 无法检查原文件。")?;
                if !meta.is_file() || meta.file_type().is_symlink() {
                    return Err("RECOVERY_PATH: 原文件类型不安全。".into());
                }
                fs::rename(&path, quarantine.join(name))
                    .map_err(|_| "RECOVERY_IO: 无法保护原数据库，请关闭使用它的程序。")?;
                moved.push(name);
            }
        }
        fs::rename(&staged, root.join("nexus.sqlite"))
            .map_err(|_| "RECOVERY_IO: 无法安装已验证的数据库。")?;
        Ok(())
    })();
    if let Err(error) = attempt {
        for name in moved.iter().rev() {
            fs::rename(quarantine.join(name), root.join(name))
                .map_err(|_| "RECOVERY_ROLLBACK: 回滚未完成，保护目录和恢复标记已保留。")?;
        }
        return Err(error);
    }
    fs::remove_file(root.join("recovery.pending"))
        .map_err(|_| "RECOVERY_IO: 数据已恢复，恢复标记未清理，请重试恢复。")?;
    Ok(())
}
