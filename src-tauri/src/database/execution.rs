use super::*;
use crate::execution::types::{RunLog, RunRecord, StartInput};
use rusqlite::{params, OptionalExtension};

pub struct ExecutionRepository;
impl ExecutionRepository {
    pub fn interrupted(conn: &Connection) -> Result<()> {
        conn.execute("UPDATE task_runs SET status='interrupted',error='EXEC_INTERRUPTED',finished_at=?1 WHERE status='running'",[now()]).map_err(db_error)?;
        Ok(())
    }
    pub fn list(conn: &Connection) -> Result<Vec<RunRecord>> {
        conn.prepare("SELECT id,task_id,agent_id,title,kind,cwd,status,pid,exit_code,error,created_at,finished_at,duration_ms FROM task_runs ORDER BY created_at DESC,id DESC LIMIT 200").map_err(db_error)?
            .query_map([],|r| Ok(RunRecord{id:r.get(0)?,task_id:r.get(1)?,agent_id:r.get(2)?,title:r.get(3)?,kind:r.get(4)?,cwd:r.get(5)?,status:r.get(6)?,pid:r.get(7)?,exit_code:r.get(8)?,error:r.get(9)?,created_at:r.get(10)?,finished_at:r.get(11)?,duration_ms:r.get(12)?})).map_err(db_error)?.collect::<rusqlite::Result<_>>().map_err(db_error)
    }
    pub fn logs(conn: &Connection, id: &str, after: i64) -> Result<Vec<RunLog>> {
        conn.prepare("SELECT seq,run_id,content,created_at FROM run_logs WHERE run_id=?1 AND seq>?2 ORDER BY seq LIMIT 256").map_err(db_error)?
            .query_map(params![id,after],|r|Ok(RunLog{seq:r.get(0)?,run_id:r.get(1)?,content:r.get(2)?,created_at:r.get(3)?})).map_err(db_error)?.collect::<rusqlite::Result<_>>().map_err(db_error)
    }
}
impl Database {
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
        self.conn.execute("INSERT INTO task_runs(id,task_id,agent_id,title,kind,cwd,status,created_at) VALUES(?1,?2,?3,?4,?5,?6,'running',?7)",params![id,input.task_id,input.agent_id,input.title,input.kind,input.cwd,now()]).map_err(db_error)?;
        Ok(())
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
        self.conn.execute("UPDATE task_runs SET status=?2,exit_code=?3,error=?4,duration_ms=?5,finished_at=?6 WHERE id=?1 AND status='running'",params![id,status,code,error,duration,now()]).map_err(db_error)?;
        self.auto_backup();
        Ok(())
    }
}
