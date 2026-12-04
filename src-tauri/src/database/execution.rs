use super::*;
use crate::execution::types::{RunLog, RunRecord, StartInput};
use rusqlite::{params, OptionalExtension};

pub struct ExecutionRepository;
const RUN_COLUMNS: &str = "id,task_id,agent_id,title,kind,cwd,status,pid,exit_code,error,created_at,finished_at,duration_ms";
fn run_row(r: &rusqlite::Row<'_>) -> rusqlite::Result<RunRecord> {
    Ok(RunRecord {
        id: r.get(0)?,
        task_id: r.get(1)?,
        agent_id: r.get(2)?,
        title: r.get(3)?,
        kind: r.get(4)?,
        cwd: r.get(5)?,
        status: r.get(6)?,
        pid: r.get(7)?,
        exit_code: r.get(8)?,
        error: r.get(9)?,
        created_at: r.get(10)?,
        finished_at: r.get(11)?,
        duration_ms: r.get(12)?,
    })
}
impl ExecutionRepository {
    pub fn get(conn: &Connection, id: &str) -> Result<RunRecord> {
        conn.query_row(
            &format!("SELECT {RUN_COLUMNS} FROM task_runs WHERE id=?1"),
            [id],
            run_row,
        )
        .optional()
        .map_err(db_error)?
        .ok_or("EXEC_MISSING".into())
    }
    pub fn history(
        conn: &Connection,
        cursor: Option<&history::HistoryCursor>,
    ) -> Result<history::HistoryPage<RunRecord>> {
        let key = |r: &RunRecord| history::HistoryCursor {
            created_at: r.created_at.clone(),
            id: r.id.clone(),
        };
        match cursor {
            Some(c) => {
                c.validate()?;
                history::page(conn, &format!("SELECT {RUN_COLUMNS} FROM task_runs WHERE (created_at,id)<(?1,?2) ORDER BY created_at DESC,id DESC LIMIT 51"), params![c.created_at,c.id], run_row, key)
            }
            None => history::page(
                conn,
                &format!(
                    "SELECT {RUN_COLUMNS} FROM task_runs ORDER BY created_at DESC,id DESC LIMIT 51"
                ),
                [],
                run_row,
                key,
            ),
        }
    }
    pub fn interrupted(conn: &Connection) -> Result<()> {
        conn.execute("UPDATE task_runs SET status='interrupted',error='EXEC_INTERRUPTED',finished_at=?1 WHERE status='running'",[now()]).map_err(db_error)?;
        Ok(())
    }
    pub fn list(conn: &Connection) -> Result<Vec<RunRecord>> {
        conn.prepare(&format!("SELECT {RUN_COLUMNS} FROM task_runs WHERE status='running' OR id IN (SELECT id FROM task_runs ORDER BY created_at DESC,id DESC LIMIT 200) ORDER BY created_at DESC,id DESC")).map_err(db_error)?
            .query_map([], run_row).map_err(db_error)?.collect::<rusqlite::Result<_>>().map_err(db_error)
    }
    pub fn logs(conn: &Connection, id: &str, after: i64) -> Result<Vec<RunLog>> {
        conn.prepare("SELECT seq,run_id,content,created_at FROM run_logs WHERE run_id=?1 AND seq>?2 ORDER BY seq LIMIT 256").map_err(db_error)?
            .query_map(params![id,after],|r|Ok(RunLog{seq:r.get(0)?,run_id:r.get(1)?,content:r.get(2)?,created_at:r.get(3)?})).map_err(db_error)?.collect::<rusqlite::Result<_>>().map_err(db_error)
    }
}
impl Database {
    pub fn execution_history(
        &self,
        cursor: Option<&history::HistoryCursor>,
    ) -> Result<history::HistoryPage<RunRecord>> {
        self.ensure_usable()?;
        ExecutionRepository::history(&self.conn, cursor)
    }
    pub fn execution_overview(&self) -> Result<Value> {
        self.ensure_usable()?;
        let agents=self.conn.prepare("SELECT agent_id FROM task_runs WHERE status='running' AND agent_id IS NOT NULL UNION SELECT json_extract(n.value,'$.agentId') FROM plan_runs r JOIN json_each(r.nodes_json) n JOIN plan_steps s ON s.run_id=r.id AND s.node_id=json_extract(n.value,'$.id') WHERE r.status='running' AND s.status='running' AND json_extract(n.value,'$.agentId') IS NOT NULL").map_err(db_error)?.query_map([],|r|r.get::<_,String>(0)).map_err(db_error)?.collect::<rusqlite::Result<Vec<_>>>().map_err(db_error)?;
        let count:i64=self.conn.query_row("SELECT (SELECT COUNT(*) FROM plan_runs WHERE status='running')+(SELECT COUNT(*) FROM task_runs WHERE status='running' AND id NOT IN (SELECT process_id FROM plan_steps WHERE status='running' AND process_id IS NOT NULL))",[],|r|r.get(0)).map_err(db_error)?;
        Ok(json!({"runs":self.execution_runs()?,"activeAgentIds":agents,"activeTaskCount":count}))
    }
    pub fn execution_statistics(&self, days: u32) -> Result<Value> {
        self.ensure_usable()?;
        if ![7, 30].contains(&days) {
            return Err("EXEC_INPUT".into());
        }
        let since = (chrono::Utc::now().date_naive() - chrono::Duration::days(i64::from(days) - 1))
            .to_string();
        self.conn.query_row("SELECT COUNT(*),COALESCE(SUM(status='success'),0),AVG(duration_ms) FROM task_runs WHERE created_at>=?1 AND status<>'running'",[since],|r|Ok(json!({"completed":r.get::<_,i64>(0)?,"succeeded":r.get::<_,i64>(1)?,"averageDurationMs":r.get::<_,Option<f64>>(2)?}))).map_err(db_error)
    }
    pub fn execution_runs(&self) -> Result<Vec<RunRecord>> {
        self.ensure_usable()?;
        ExecutionRepository::list(&self.conn)
    }
    pub fn execution_logs(&self, id: &str, after: i64) -> Result<Vec<RunLog>> {
        self.ensure_usable()?;
        ExecutionRepository::logs(&self.conn, id, after)
    }
    pub fn execution_start(&mut self, id: &str, input: &StartInput) -> Result<()> {
        self.ensure_usable()?;
        if let Some(agent) = &input.agent_id {
            let status: Option<(String, String)> = self
                .conn
                .query_row(
                    "SELECT status,agent_type FROM agents WHERE id=?1",
                    [agent],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .optional()
                .map_err(db_error)?;
            let Some((status, kind)) = status else {
                return Err("EXEC_AGENT_MISSING".into());
            };
            if status == "disabled" || kind != input.kind {
                return Err("EXEC_AGENT_DISABLED".into());
            }
        }
        if let Some(task) = &input.task_id {
            let status: Option<String> = self
                .conn
                .query_row("SELECT status FROM tasks WHERE id=?1", [task], |r| r.get(0))
                .optional()
                .map_err(db_error)?;
            if status.as_deref() != Some("draft") {
                return Err("EXEC_TASK_MISSING".into());
            }
        }
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(db_error)?;
        tx.execute("INSERT INTO task_runs(id,task_id,agent_id,title,kind,cwd,status,created_at) VALUES(?1,?2,?3,?4,?5,?6,'running',?7)",params![id,input.task_id,input.agent_id,input.title,input.kind,input.cwd,now()]).map_err(db_error)?;
        if let Some(task) = &input.task_id {
            TaskLogRepository::append(
                &tx,
                &TaskLog {
                    id: uuid::Uuid::new_v4().to_string(),
                    task_id: task.clone(),
                    log_level: "info".into(),
                    content: format!("execution:{id} · running"),
                    created_at: now(),
                },
            )?;
        }
        tx.commit().map_err(db_error)
    }
    pub fn execution_pid(&mut self, id: &str, pid: Option<u32>) -> Result<()> {
        self.conn
            .execute("UPDATE task_runs SET pid=?2 WHERE id=?1", params![id, pid])
            .map_err(db_error)?;
        Ok(())
    }
    pub fn execution_output(&mut self, id: &str, text: &str) -> Result<()> {
        self.ensure_usable()?;
        self.conn
            .execute(
                "INSERT INTO run_logs(run_id,content,created_at) VALUES(?1,?2,?3)",
                params![id, text, now()],
            )
            .map_err(db_error)?;
        Ok(())
    }
    pub fn execution_finish(
        &mut self,
        id: &str,
        status: &str,
        code: Option<u32>,
        error: Option<&str>,
        duration: i64,
    ) -> Result<()> {
        self.ensure_usable()?;
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(db_error)?;
        let changed=tx.execute("UPDATE task_runs SET status=?2,exit_code=?3,error=?4,duration_ms=?5,finished_at=?6 WHERE id=?1 AND status='running'",params![id,status,code,error,duration,now()]).map_err(db_error)?;
        if changed == 1 {
            let task: Option<String> = tx
                .query_row("SELECT task_id FROM task_runs WHERE id=?1", [id], |r| {
                    r.get(0)
                })
                .map_err(db_error)?;
            if let Some(task_id) = task {
                TaskLogRepository::append(
                    &tx,
                    &TaskLog {
                        id: uuid::Uuid::new_v4().to_string(),
                        task_id,
                        log_level: if status == "failed" { "error" } else { "info" }.into(),
                        content: format!("execution:{id} · {status}"),
                        created_at: now(),
                    },
                )?;
            }
        }
        tx.commit().map_err(db_error)?;
        self.auto_backup();
        Ok(())
    }
}
