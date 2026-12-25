use super::*;
use crate::{automation::types::*, orchestration::types::Plan};
use rusqlite::params;
pub struct ScheduleRepository;
const SCHEDULE_RUN_COLUMNS: &str =
    "id,schedule_id,name,scheduled_at,status,plan_run_id,error,created_at,finished_at";
fn schedule_run_row(r: &rusqlite::Row<'_>) -> rusqlite::Result<ScheduleRun> {
    Ok(ScheduleRun {
        id: r.get(0)?,
        schedule_id: r.get(1)?,
        name: r.get(2)?,
        scheduled_at: r.get(3)?,
        status: r.get(4)?,
        plan_run_id: r.get(5)?,
        error: r.get(6)?,
        created_at: r.get(7)?,
        finished_at: r.get(8)?,
    })
}
impl ScheduleRepository {
    fn history(
        conn: &Connection,
        cursor: Option<&history::HistoryCursor>,
    ) -> Result<history::HistoryPage<ScheduleRun>> {
        let key = |r: &ScheduleRun| history::HistoryCursor {
            created_at: r.created_at.clone(),
            id: r.id.clone(),
        };
        match cursor {
            Some(c) => {
                c.validate()?;
                history::page(conn, &format!("SELECT {SCHEDULE_RUN_COLUMNS} FROM schedule_runs WHERE (created_at,id)<(?1,?2) ORDER BY created_at DESC,id DESC LIMIT 51"), params![c.created_at,c.id], schedule_run_row, key)
            }
            None => history::page(conn, &format!("SELECT {SCHEDULE_RUN_COLUMNS} FROM schedule_runs ORDER BY created_at DESC,id DESC LIMIT 51"), [], schedule_run_row, key),
        }
    }
    pub fn interrupted(conn: &Connection) -> Result<()> {
        Self::synchronize(conn)?;
        conn.execute("UPDATE schedule_runs SET status='interrupted',error='SCHEDULE_INTERRUPTED',finished_at=?1 WHERE status IN ('dispatching','running')",[now()]).map_err(db_error)?;
        Ok(())
    }
    pub fn pause_restored(conn: &Connection) -> Result<()> {
        conn.execute(
            "UPDATE schedules SET enabled=0,version=version+1,updated_at=?1",
            [now()],
        )
        .map_err(db_error)?;
        Self::interrupted(conn)
    }
    fn list(conn: &Connection) -> Result<Vec<Schedule>> {
        conn.prepare("SELECT id,version,name,plan_id,plan_version,enabled,interval_seconds,missed_policy,next_run_at,updated_at FROM schedules ORDER BY updated_at DESC").map_err(db_error)?.query_map([],|r|Ok(Schedule{id:r.get(0)?,version:r.get(1)?,name:r.get(2)?,plan_id:r.get(3)?,plan_version:r.get(4)?,enabled:r.get(5)?,interval_seconds:r.get(6)?,missed_policy:r.get(7)?,next_run_at:r.get(8)?,updated_at:r.get(9)?})).map_err(db_error)?.collect::<rusqlite::Result<_>>().map_err(db_error)
    }
    fn synchronize(conn: &Connection) -> Result<()> {
        conn.execute(
            "UPDATE schedule_runs
             SET status=(SELECT status FROM plan_runs WHERE id=schedule_runs.plan_run_id),
                 finished_at=(SELECT finished_at FROM plan_runs WHERE id=schedule_runs.plan_run_id),
                 error=CASE
                     WHEN (SELECT status FROM plan_runs WHERE id=schedule_runs.plan_run_id)='failed'
                     THEN COALESCE(
                         (SELECT error FROM plan_steps
                          WHERE run_id=schedule_runs.plan_run_id AND status='failed' AND error IS NOT NULL
                          ORDER BY rowid LIMIT 1),
                         schedule_runs.error
                     )
                     ELSE schedule_runs.error
                 END
             WHERE schedule_runs.status='running'
               AND schedule_runs.plan_run_id IN (SELECT id FROM plan_runs WHERE status<>'running')",
            [],
        )
        .map_err(db_error)?;
        Ok(())
    }
}
impl Database {
    pub fn schedule_request(&mut self, request: ScheduleRequest) -> Result<Value> {
        self.ensure_usable()?;
        match request {
            ScheduleRequest::History { cursor } => {
                ScheduleRepository::synchronize(&self.conn)?;
                Ok(json!(ScheduleRepository::history(
                    &self.conn,
                    cursor.as_ref()
                )?))
            }
            ScheduleRequest::Overview => {
                ScheduleRepository::synchronize(&self.conn)?;
                let runs=self.conn.prepare("SELECT id,schedule_id,name,scheduled_at,status,plan_run_id,error,created_at,finished_at FROM schedule_runs ORDER BY created_at DESC LIMIT 100").map_err(db_error)?.query_map([],|r|Ok(ScheduleRun{id:r.get(0)?,schedule_id:r.get(1)?,name:r.get(2)?,scheduled_at:r.get(3)?,status:r.get(4)?,plan_run_id:r.get(5)?,error:r.get(6)?,created_at:r.get(7)?,finished_at:r.get(8)?})).map_err(db_error)?.collect::<rusqlite::Result<Vec<_>>>().map_err(db_error)?;
                Ok(json!({"schedules":ScheduleRepository::list(&self.conn)?,"runs":runs}))
            }
            ScheduleRequest::Save(input) => {
                if input.name.trim().is_empty()
                    || input.name.chars().count() > 120
                    || !(60..=2678400).contains(&input.interval_seconds)
                    || !["skip", "once"].contains(&input.missed_policy.as_str())
                {
                    return Err("SCHEDULE_INPUT".into());
                }
                let tx = self
                    .conn
                    .transaction_with_behavior(TransactionBehavior::Immediate)
                    .map_err(db_error)?;
                let version: i64 = tx
                    .query_row(
                        "SELECT version FROM execution_plans WHERE id=?1",
                        [&input.plan_id],
                        |r| r.get(0),
                    )
                    .map_err(|_| "PLAN_CONFLICT")?;
                let next = (chrono::Utc::now() + chrono::Duration::seconds(input.interval_seconds))
                    .to_rfc3339_opts(chrono::SecondsFormat::Millis, true);
                let id = input
                    .id
                    .clone()
                    .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
                if input.id.is_some() {
                    if tx.execute("UPDATE schedules SET name=?2,plan_id=?3,plan_version=?4,enabled=?5,interval_seconds=?6,missed_policy=?7,next_run_at=?8,updated_at=?9,version=version+1 WHERE id=?1 AND version=?10",params![id,input.name.trim(),input.plan_id,version,input.enabled,input.interval_seconds,input.missed_policy,next,now(),input.version]).map_err(db_error)?!=1{return Err("SCHEDULE_CONFLICT".into());}
                } else {
                    tx.execute("INSERT INTO schedules(id,name,plan_id,plan_version,enabled,interval_seconds,missed_policy,next_run_at,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?9)",params![id,input.name.trim(),input.plan_id,version,input.enabled,input.interval_seconds,input.missed_policy,next,now()]).map_err(db_error)?;
                }
                tx.commit().map_err(db_error)?;
                self.auto_backup();
                Ok(json!(id))
            }
            ScheduleRequest::Delete { id, version } => {
                if self
                    .conn
                    .execute(
                        "DELETE FROM schedules WHERE id=?1 AND version=?2",
                        params![id, version],
                    )
                    .map_err(db_error)?
                    != 1
                {
                    return Err("SCHEDULE_CONFLICT".into());
                }
                self.auto_backup();
                Ok(Value::Null)
            }
        }
    }
    // Claim and advance the due time in one transaction; never replay a claimed occurrence.
    pub fn schedule_claim_with_changes(
        &mut self,
        at: chrono::DateTime<chrono::Utc>,
    ) -> Result<(Option<(String, Plan)>, bool)> {
        let before = self.conn.total_changes();
        let claim = self.schedule_claim(at)?;
        // Includes missed/invalid occurrences and synchronization of completed runs.
        Ok((claim, self.conn.total_changes() != before))
    }
    pub fn schedule_claim(
        &mut self,
        at: chrono::DateTime<chrono::Utc>,
    ) -> Result<Option<(String, Plan)>> {
        self.ensure_usable()?;
        ScheduleRepository::synchronize(&self.conn)?;
        let stamp = at.to_rfc3339_opts(chrono::SecondsFormat::Millis, true);
        let Some(item) = ScheduleRepository::list(&self.conn)?
            .into_iter()
            .filter(|s| s.enabled && s.next_run_at <= stamp)
            .min_by(|a, b| a.next_run_at.cmp(&b.next_run_at))
        else {
            return Ok(None);
        };
        let plan = self.plan(&item.plan_id, item.plan_version);
        let due =
            chrono::DateTime::parse_from_rfc3339(&item.next_run_at).map_err(|_| "SCHEDULE_DATA")?;
        let skipped = item.missed_policy == "skip"
            && at.signed_duration_since(due).num_seconds() >= item.interval_seconds;
        let next = (at + chrono::Duration::seconds(item.interval_seconds))
            .to_rfc3339_opts(chrono::SecondsFormat::Millis, true);
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(db_error)?;
        if tx.execute("UPDATE schedules SET next_run_at=?2,enabled=?3 WHERE id=?1 AND enabled=1 AND next_run_at=?4 AND version=?5",params![item.id,next,plan.is_ok(),item.next_run_at,item.version]).map_err(db_error)?!=1{return Ok(None)};
        let id = uuid::Uuid::new_v4().to_string();
        let status = if plan.is_err() {
            "failed"
        } else if skipped {
            "skipped"
        } else {
            "dispatching"
        };
        tx.execute("INSERT INTO schedule_runs(id,schedule_id,name,scheduled_at,status,error,created_at,finished_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)",params![id,item.id,item.name,item.next_run_at,status,plan.as_ref().err(),stamp,if status=="dispatching"{None}else{Some(&stamp)}]).map_err(db_error)?;
        tx.commit().map_err(db_error)?;
        if skipped || plan.is_err() {
            return Ok(None);
        };
        Ok(Some((id, plan?)))
    }
    pub fn schedule_dispatched(&mut self, id: &str, result: &Result<String>) -> Result<()> {
        self.ensure_usable()?;
        let changed = match result {
            Ok(run) => self
                .conn
                .execute(
                    "UPDATE schedule_runs SET status='running',plan_run_id=?2 WHERE id=?1 AND status='dispatching'",
                    params![id, run],
                )
                .map_err(db_error)?,
            Err(error) => self
                .conn
                .execute(
                    "UPDATE schedule_runs SET status='failed',error=?2,finished_at=?3 WHERE id=?1 AND status='dispatching'",
                    params![id, error, now()],
                )
                .map_err(db_error)?,
        };
        if changed != 1 {
            return Err("SCHEDULE_CLAIM_LOST".into());
        }
        Ok(())
    }
}
