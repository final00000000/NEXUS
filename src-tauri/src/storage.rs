use serde::Serialize;
use serde_json::Value;
#[cfg(test)]
use std::io::Write;
use std::{
    collections::HashSet,
    fs::{self, File},
    path::Path,
};

const FILE_NAME: &str = "workspace-v1.json";
const BACKUP_NAME: &str = "workspace-v1.backup.json";
const MAX_BYTES: u64 = 8 * 1024 * 1024;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadResult {
    pub snapshot: Option<Value>,
    pub warning: Option<String>,
}

fn bounded_text(value: &Value, limit: usize) -> bool {
    value
        .as_str()
        .is_some_and(|v| v.encode_utf16().count() <= limit)
}

fn entity(value: &Value) -> bool {
    bounded_text(&value["id"], 128)
        && value["id"].as_str().is_some_and(|s| !s.is_empty())
        && value["version"]
            .as_u64()
            .is_some_and(|v| v > 0 && v <= 9_007_199_254_740_991)
        && ["createdAt", "updatedAt"].iter().all(|key| {
            value[key]
                .as_str()
                .is_some_and(|date| chrono::DateTime::parse_from_rfc3339(date).is_ok())
        })
}

fn unique(items: &[Value]) -> bool {
    items
        .iter()
        .map(|item| item["id"].as_str())
        .collect::<HashSet<_>>()
        .len()
        == items.len()
}

pub(crate) fn validate(value: &Value) -> Result<(), String> {
    if value["schemaVersion"].as_u64() != Some(1) {
        return Err("工作区版本不兼容，请使用匹配版本的 NEXUS。".into());
    }
    let fail = || "工作区数据校验失败，原文件保持不变。".to_owned();
    let tasks = value["tasks"].as_array().ok_or_else(fail)?;
    let activities = value["activities"].as_array().ok_or_else(fail)?;
    let workflow = &value["workflow"];
    let nodes = workflow["nodes"].as_array().ok_or_else(fail)?;
    let edges = workflow["edges"].as_array().ok_or_else(fail)?;
    let preferences = &value["preferences"];
    let valid = value["revision"]
        .as_u64()
        .is_some_and(|v| v <= 9_007_199_254_740_991)
        && bounded_text(&value["workspaceName"], 80)
        && value["workspaceName"]
            .as_str()
            .is_some_and(|s| !s.trim().is_empty())
        && matches!(preferences["theme"].as_str(), Some("dark" | "light"))
        && preferences["sidebarCollapsed"].is_boolean()
        && preferences["reducedMotion"].is_boolean()
        && (preferences.get("locale").is_none()
            || matches!(preferences["locale"].as_str(), Some("zh-CN" | "en-US")))
        && tasks.len() <= 10000
        && unique(tasks)
        && tasks.iter().all(|t| {
            entity(t)
                && bounded_text(&t["title"], 120)
                && t["title"].as_str().is_some_and(|s| !s.trim().is_empty())
                && bounded_text(&t["description"], 2000)
                && matches!(
                    t["target"].as_str(),
                    Some("unassigned" | "codex" | "gemini")
                )
                && matches!(t["status"].as_str(), Some("draft" | "archived"))
        })
        && activities.len() <= 500
        && unique(activities)
        && activities.iter().all(|a| {
            entity(a)
                && bounded_text(&a["summary"], 500)
                && matches!(a["kind"].as_str(), Some("task" | "settings" | "workflow"))
        })
        && entity(workflow)
        && bounded_text(&workflow["name"], 120)
        && nodes.len() <= 100
        && unique(nodes)
        && nodes.iter().all(|n| {
            bounded_text(&n["id"], 128)
                && n["id"].as_str().is_some_and(|s| !s.is_empty())
                && bounded_text(&n["label"], 120)
                && matches!(
                    n["type"].as_str(),
                    Some("agent" | "model" | "condition" | "tool")
                )
                && n["x"].as_f64().is_some_and(f64::is_finite)
                && n["y"].as_f64().is_some_and(f64::is_finite)
        })
        && edges.len() <= 300
        && unique(edges)
        && edges.iter().all(|e| {
            bounded_text(&e["id"], 256)
                && nodes.iter().any(|n| n["id"] == e["source"])
                && nodes.iter().any(|n| n["id"] == e["target"])
        });
    if !valid {
        return Err(fail());
    }
    Ok(())
}

fn read_snapshot(path: &Path) -> Result<Value, String> {
    let metadata = fs::metadata(path).map_err(|e| format!("读取工作区元数据失败：{e}"))?;
    if metadata.len() > MAX_BYTES {
        return Err("工作区文件超过 8 MB 限制，已停止载入。".into());
    }
    let data = fs::read(path).map_err(|e| format!("读取工作区失败：{e}"))?;
    let value: Value =
        serde_json::from_slice(&data).map_err(|_| "工作区 JSON 已损坏。".to_owned())?;
    validate(&value)?;
    Ok(value)
}

fn storage_lock(directory: &Path) -> Result<File, String> {
    fs::create_dir_all(directory).map_err(|e| format!("无法创建应用数据目录：{e}"))?;
    let lock = fs::OpenOptions::new()
        .create(true)
        .truncate(false)
        .read(true)
        .write(true)
        .open(directory.join("workspace.lock"))
        .map_err(|e| format!("无法打开工作区锁：{e}"))?;
    lock.try_lock()
        .map_err(|_| "另一个 NEXUS 实例正在保存工作区，请稍后重试。".to_owned())?;
    Ok(lock)
}

pub fn load(directory: &Path) -> Result<LoadResult, String> {
    let _lock = storage_lock(directory)?;
    load_unlocked(directory)
}

fn load_unlocked(directory: &Path) -> Result<LoadResult, String> {
    let main = directory.join(FILE_NAME);
    let backup = directory.join(BACKUP_NAME);
    if !main.exists() && !backup.exists() {
        return Ok(LoadResult {
            snapshot: None,
            warning: None,
        });
    }
    match read_snapshot(&main) {
        Ok(snapshot) => Ok(LoadResult {
            snapshot: Some(snapshot),
            warning: None,
        }),
        Err(error) => {
            if error.contains("版本不兼容") {
                return Err(error);
            }
            let snapshot = read_snapshot(&backup)
                .map_err(|_| format!("{error} 没有可用备份；未重置或覆盖原文件。"))?;
            Ok(LoadResult {
                snapshot: Some(snapshot),
                warning: Some(
                    "主工作区不可用，已载入上一份有效备份。保存前不会覆盖原文件。".into(),
                ),
            })
        }
    }
}

#[cfg(test)]
fn atomic_write(directory: &Path, name: &str, bytes: &[u8]) -> Result<(), String> {
    let temporary = directory.join(format!("{name}.tmp"));
    let mut file = File::create(&temporary).map_err(|e| format!("无法创建临时文件：{e}"))?;
    file.write_all(bytes)
        .and_then(|_| file.sync_all())
        .map_err(|e| format!("工作区写入失败：{e}"))?;
    drop(file);
    fs::rename(&temporary, directory.join(name)).map_err(|e| format!("工作区文件替换失败：{e}"))
}

#[cfg(test)]
pub fn save(directory: &Path, snapshot: Value) -> Result<(), String> {
    validate(&snapshot)?;
    let data = serde_json::to_vec_pretty(&snapshot).map_err(|_| "工作区序列化失败。".to_owned())?;
    if data.len() as u64 > MAX_BYTES {
        return Err("工作区超过 8 MB，未保存。".into());
    }
    let _lock = storage_lock(directory)?;
    let previous = load_unlocked(directory)?.snapshot;
    if let Some(ref value) = previous {
        if snapshot["revision"].as_u64()
            != value["revision"].as_u64().and_then(|v| v.checked_add(1))
        {
            return Err("工作区已被其他窗口更新，请重新载入后重试。".into());
        }
        let backup = serde_json::to_vec_pretty(value).map_err(|_| "备份序列化失败。".to_owned())?;
        atomic_write(directory, BACKUP_NAME, &backup)?;
    }
    atomic_write(directory, FILE_NAME, &data)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn sample(revision: u64) -> Value {
        serde_json::json!({ "schemaVersion": 1, "revision": revision, "workspaceName": "Test", "preferences": { "theme": "dark", "sidebarCollapsed": false, "reducedMotion": false }, "tasks": [], "activities": [], "workflow": { "id": "w1", "name": "Flow", "version": 1, "createdAt": "2026-11-28T00:00:00Z", "updatedAt": "2026-11-28T00:00:00Z", "nodes": [], "edges": [] } })
    }
    #[test]
    fn persists_and_recovers_valid_backup() {
        let dir = tempfile::tempdir().unwrap();
        save(dir.path(), sample(0)).unwrap();
        save(dir.path(), sample(1)).unwrap();
        assert_eq!(load(dir.path()).unwrap().snapshot.unwrap()["revision"], 1);
        fs::write(dir.path().join(FILE_NAME), b"broken").unwrap();
        let recovered = load(dir.path()).unwrap();
        assert!(recovered.warning.is_some());
        assert_eq!(recovered.snapshot.unwrap()["revision"], 0);
        save(dir.path(), sample(1)).unwrap();
        assert!(load(dir.path()).unwrap().warning.is_none());
    }
    #[test]
    fn refuses_future_schema_and_preserves_file() {
        let dir = tempfile::tempdir().unwrap();
        save(dir.path(), sample(0)).unwrap();
        save(dir.path(), sample(1)).unwrap();
        let mut future = sample(2);
        future["schemaVersion"] = 2.into();
        let bytes = serde_json::to_vec(&future).unwrap();
        fs::write(dir.path().join(FILE_NAME), &bytes).unwrap();
        assert!(load(dir.path()).is_err());
        assert!(save(dir.path(), sample(2)).is_err());
        assert_eq!(fs::read(dir.path().join(FILE_NAME)).unwrap(), bytes);
    }
    #[test]
    fn rejects_stale_write_and_orphan_edge() {
        let dir = tempfile::tempdir().unwrap();
        save(dir.path(), sample(0)).unwrap();
        save(dir.path(), sample(1)).unwrap();
        assert!(save(dir.path(), sample(1)).is_err());
        let mut invalid = sample(2);
        invalid["workflow"]["edges"] =
            serde_json::json!([{ "id": "edge", "source": "missing", "target": "other" }]);
        assert!(save(dir.path(), invalid).is_err());
        assert_eq!(load(dir.path()).unwrap().snapshot.unwrap()["revision"], 1);
    }
    #[test]
    fn corrupt_without_backup_never_resets() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join(FILE_NAME), b"bad").unwrap();
        assert!(load(dir.path()).is_err());
        assert!(save(dir.path(), sample(0)).is_err());
        assert_eq!(fs::read(dir.path().join(FILE_NAME)).unwrap(), b"bad");
    }
    #[test]
    fn concurrent_writers_cannot_overwrite_the_same_revision() {
        let dir = tempfile::tempdir().unwrap();
        save(dir.path(), sample(0)).unwrap();
        let barrier = std::sync::Arc::new(std::sync::Barrier::new(2));
        let handles: Vec<_> = (0..2)
            .map(|_| {
                let path = dir.path().to_owned();
                let barrier = barrier.clone();
                std::thread::spawn(move || {
                    barrier.wait();
                    save(&path, sample(1)).is_ok()
                })
            })
            .collect();
        let succeeded = handles
            .into_iter()
            .filter_map(|handle| handle.join().ok())
            .filter(|success| *success)
            .count();
        assert_eq!(succeeded, 1);
        assert_eq!(load(dir.path()).unwrap().snapshot.unwrap()["revision"], 1);
    }
}
