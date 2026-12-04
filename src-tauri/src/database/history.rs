use super::{db_error, Result};
use rusqlite::{Connection, Params, Row};
use serde::{Deserialize, Serialize};

pub const PAGE_SIZE: usize = 50;
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct HistoryCursor {
    pub created_at: String,
    pub id: String,
}
impl HistoryCursor {
    pub fn validate(&self) -> Result<()> {
        if self.id.is_empty()
            || self.id.len() > 128
            || self.created_at.len() > 40
            || chrono::DateTime::parse_from_rfc3339(&self.created_at).is_err()
        {
            return Err("HISTORY_CURSOR".into());
        }
        Ok(())
    }
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryPage<T> {
    pub items: Vec<T>,
    pub next_cursor: Option<HistoryCursor>,
}
// SQL and row mappings remain owned by each repository; this only bounds page size.
pub(super) fn page<T>(
    conn: &Connection,
    sql: &str,
    params: impl Params,
    map: impl FnMut(&Row<'_>) -> rusqlite::Result<T>,
    key: impl Fn(&T) -> HistoryCursor,
) -> Result<HistoryPage<T>> {
    let mut items = conn
        .prepare(sql)
        .map_err(db_error)?
        .query_map(params, map)
        .map_err(db_error)?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(db_error)?;
    let more = items.len() > PAGE_SIZE;
    items.truncate(PAGE_SIZE);
    let next_cursor = if more { items.last().map(key) } else { None };
    Ok(HistoryPage { items, next_cursor })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::automation::types::ScheduleRequest;
    use crate::database::Database;
    use serde_json::{json, Value};

    fn read(db: &mut Database, kind: &str, cursor: Option<HistoryCursor>) -> Value {
        match kind {
            "process" => json!(db.execution_history(cursor.as_ref()).unwrap()),
            "schedule" => db
                .schedule_request(ScheduleRequest::History { cursor })
                .unwrap(),
            _ => json!(db.plan_history(kind, cursor.as_ref()).unwrap()),
        }
    }
    #[test]
    fn all_history_pages_survive_limits_ties_inserts_and_deleted_definitions() {
        let root = tempfile::tempdir().unwrap();
        let mut db = Database::open(root.path()).unwrap();
        let stamp = "2026-12-01T00:00:00.000Z";
        db.conn.execute("INSERT INTO execution_plans(id,name,kind,nodes_json,created_at,updated_at) VALUES('definition','test','workflow','[]',?1,?1)",[stamp]).unwrap();
        for i in 0..231 {
            let id = format!("row-{i:04}");
            db.conn.execute("INSERT INTO task_runs(id,title,kind,cwd,status,created_at) VALUES(?1,?1,'command','C:\\','success',?2)",rusqlite::params![id,stamp]).unwrap();
            for kind in ["workflow", "collaboration"] {
                db.conn.execute("INSERT INTO plan_runs(id,plan_id,name,kind,nodes_json,status,created_at) VALUES(?1,'definition',?1,?2,'[]','success',?3)",rusqlite::params![format!("{kind}-{id}"),kind,stamp]).unwrap();
            }
            db.conn.execute("INSERT INTO schedule_runs(id,name,scheduled_at,status,created_at) VALUES(?1,?1,?2,'success',?2)",rusqlite::params![id,stamp]).unwrap();
        }
        db.conn
            .execute("DELETE FROM execution_plans WHERE id='definition'", [])
            .unwrap();
        db.conn
            .execute(
                "UPDATE task_runs SET status='running' WHERE id='row-0000'",
                [],
            )
            .unwrap();
        db.conn
            .execute(
                "UPDATE plan_runs SET status='running' WHERE id='workflow-row-0000'",
                [],
            )
            .unwrap();
        assert!(db
            .execution_runs()
            .unwrap()
            .iter()
            .any(|r| r.id == "row-0000"));
        assert_eq!(db.execution_run("row-0000").unwrap().id, "row-0000");
        assert!(db.plan_overview().unwrap()["runs"]
            .as_array()
            .unwrap()
            .iter()
            .any(|r| r["id"] == "workflow-row-0000"));
        for kind in ["process", "workflow", "collaboration", "schedule"] {
            let first = read(&mut db, kind, None);
            assert_eq!(first["items"].as_array().unwrap().len(), PAGE_SIZE);
            // A newer insert between pages must not shift the remaining records.
            match kind {
                "process" => db.conn.execute("INSERT INTO task_runs(id,title,kind,cwd,status,created_at) VALUES('new','new','command','C:\\','success','2026-12-02T00:00:00.000Z')",[]).unwrap(),
                "schedule" => db.conn.execute("INSERT INTO schedule_runs(id,name,scheduled_at,status,created_at) VALUES('new','new','2026-12-02T00:00:00.000Z','success','2026-12-02T00:00:00.000Z')",[]).unwrap(),
                _ => db.conn.execute("INSERT INTO plan_runs(id,name,kind,nodes_json,status,created_at) VALUES(?1,'new',?2,'[]','success','2026-12-02T00:00:00.000Z')",rusqlite::params![format!("{kind}-new"),kind]).unwrap(),
            };
            let mut page = first;
            let mut ids = vec![];
            loop {
                let items = page["items"].as_array().unwrap();
                assert!(items.len() <= PAGE_SIZE);
                for row in items {
                    ids.push(row["id"].as_str().unwrap().to_string());
                    if kind == "workflow" || kind == "collaboration" {
                        assert_eq!(row["kind"], kind);
                        assert!(row["planId"].is_null());
                    }
                }
                if page["nextCursor"].is_null() {
                    break;
                }
                let cursor = serde_json::from_value(page["nextCursor"].clone()).unwrap();
                page = read(&mut db, kind, Some(cursor));
            }
            assert_eq!(ids.len(), 231);
            assert!(ids.windows(2).all(|pair| pair[0] > pair[1]));
            assert!(read(&mut db, kind, None)["items"][0]["id"]
                .as_str()
                .unwrap()
                .contains("new"));
        }
        let invalid = HistoryCursor {
            id: "x".into(),
            created_at: "invalid".into(),
        };
        assert!(db.execution_history(Some(&invalid)).is_err());
        assert!(db.plan_history("workflow", Some(&invalid)).is_err());
        assert!(db
            .schedule_request(ScheduleRequest::History {
                cursor: Some(invalid)
            })
            .is_err());
        assert!(db.plan_history("invalid", None).is_err());
        assert!(serde_json::from_value::<HistoryCursor>(
            json!({"id":"x","createdAt":stamp,"sql":"SELECT 1"})
        )
        .is_err());
    }
}
