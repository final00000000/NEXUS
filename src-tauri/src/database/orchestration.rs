use super::*;
use crate::orchestration::types::*;
use rusqlite::params;
pub struct PlanRepository;
const PLAN_RUN_COLUMNS: &str = "id,plan_id,name,status,summary,created_at,finished_at,kind";
fn plan_run_row(r: &rusqlite::Row<'_>) -> rusqlite::Result<PlanRun> {
    Ok(PlanRun {
        id: r.get(0)?,
        plan_id: r.get(1)?,
        name: r.get(2)?,
        status: r.get(3)?,
        summary: r.get(4)?,
        created_at: r.get(5)?,
        finished_at: r.get(6)?,
        kind: r.get(7)?,
    })
}
impl PlanRepository {
    fn history(
        conn: &Connection,
        kind: &str,
        cursor: Option<&history::HistoryCursor>,
    ) -> Result<history::HistoryPage<PlanRun>> {
        if !["collaboration", "workflow"].contains(&kind) {
            return Err("PLAN_INPUT".into());
        }
        let key = |r: &PlanRun| history::HistoryCursor {
            created_at: r.created_at.clone(),
            id: r.id.clone(),
        };
        match cursor {
            Some(c) => {
                c.validate()?;
                history::page(conn, &format!("SELECT {PLAN_RUN_COLUMNS} FROM plan_runs WHERE kind=?1 AND (created_at,id)<(?2,?3) ORDER BY created_at DESC,id DESC LIMIT 51"), params![kind,c.created_at,c.id], plan_run_row, key)
            }
            None => history::page(conn, &format!("SELECT {PLAN_RUN_COLUMNS} FROM plan_runs WHERE kind=?1 ORDER BY created_at DESC,id DESC LIMIT 51"), [kind], plan_run_row, key),
        }
    }
    pub fn interrupted(conn: &Connection) -> Result<()> {
        conn.execute(
            "UPDATE plan_runs SET status='interrupted',finished_at=?1 WHERE status='running'",
            [now()],
        )
        .map_err(db_error)?;
        conn.execute("UPDATE plan_steps SET status='interrupted',error='PLAN_INTERRUPTED',finished_at=?1 WHERE status IN ('running','pending')",[now()]).map_err(db_error)?;
        Ok(())
    }
    fn plans(conn: &Connection) -> Result<Vec<Plan>> {
        let rows=conn.prepare("SELECT id,version,name,kind,nodes_json,updated_at FROM execution_plans ORDER BY updated_at DESC").map_err(db_error)?.query_map([],|r|Ok((r.get::<_,String>(0)?,r.get::<_,i64>(1)?,r.get::<_,String>(2)?,r.get::<_,String>(3)?,r.get::<_,String>(4)?,r.get::<_,String>(5)?))).map_err(db_error)?.collect::<rusqlite::Result<Vec<_>>>().map_err(db_error)?;
        rows.into_iter()
            .map(|(id, version, name, kind, nodes, updated_at)| {
                Ok(Plan {
                    id,
                    version,
                    name,
                    kind,
                    nodes: serde_json::from_str(&nodes).map_err(|_| "PLAN_DATA")?,
                    updated_at,
                })
            })
            .collect()
    }
}
impl Database {
    pub fn plan_history(
        &self,
        kind: &str,
        cursor: Option<&history::HistoryCursor>,
    ) -> Result<history::HistoryPage<PlanRun>> {
        self.ensure_usable()?;
        PlanRepository::history(&self.conn, kind, cursor)
    }
    pub fn execution_agent(&self, id: &str) -> Result<Agent> {
        self.ensure_usable()?;
        AgentRepository::list(&self.conn)?
            .into_iter()
            .find(|a| a.id == id)
            .ok_or("EXEC_AGENT_MISSING".into())
    }
    pub fn plan_overview(&self) -> Result<Value> {
        self.ensure_usable()?;
        let runs=self.conn.prepare(&format!("SELECT {PLAN_RUN_COLUMNS} FROM plan_runs WHERE status='running' OR id IN (SELECT id FROM plan_runs ORDER BY created_at DESC,id DESC LIMIT 100) ORDER BY created_at DESC,id DESC")).map_err(db_error)?.query_map([],plan_run_row).map_err(db_error)?.collect::<rusqlite::Result<Vec<_>>>().map_err(db_error)?;
        Ok(json!({"plans":PlanRepository::plans(&self.conn)?,"runs":runs}))
    }
    pub fn plan(&self, id: &str, version: i64) -> Result<Plan> {
        self.ensure_usable()?;
        PlanRepository::plans(&self.conn)?
            .into_iter()
            .find(|p| p.id == id && p.version == version)
            .ok_or("PLAN_CONFLICT".into())
    }
    pub fn plan_save(&mut self, input: PlanInput) -> Result<String> {
        self.ensure_usable()?;
        validate(&input)?;
        let id = input
            .id
            .clone()
            .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
        let stamp = now();
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(db_error)?;
        if input.id.is_some() {
            let count=tx.execute("UPDATE execution_plans SET name=?2,kind=?3,nodes_json=?4,version=version+1,updated_at=?5 WHERE id=?1 AND version=?6",params![id,input.name,input.kind,serde_json::to_string(&input.nodes).map_err(|_|"PLAN_DATA")?,stamp,input.version]).map_err(db_error)?;
            if count != 1 {
                return Err("PLAN_CONFLICT".into());
            }
            tx.execute(
                "UPDATE schedules SET enabled=0,version=version+1,updated_at=?2 WHERE plan_id=?1",
                params![id, stamp],
            )
            .map_err(db_error)?;
        } else {
            tx.execute("INSERT INTO execution_plans(id,name,kind,nodes_json,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?5)",params![id,input.name,input.kind,serde_json::to_string(&input.nodes).map_err(|_|"PLAN_DATA")?,stamp]).map_err(db_error)?;
        }
        tx.commit().map_err(db_error)?;
        self.auto_backup();
        Ok(id)
    }
    pub fn plan_delete(&mut self, id: &str, version: i64) -> Result<()> {
        self.ensure_usable()?;
        if self
            .conn
            .execute(
                "DELETE FROM execution_plans WHERE id=?1 AND version=?2",
                params![id, version],
            )
            .map_err(db_error)?
            != 1
        {
            return Err("PLAN_CONFLICT".into());
        }
        self.auto_backup();
        Ok(())
    }
    pub fn plan_start(&mut self, id: &str, plan: &Plan) -> Result<()> {
        self.ensure_usable()?;
        let tx = self.conn.transaction().map_err(db_error)?;
        tx.execute("INSERT INTO plan_runs(id,plan_id,name,nodes_json,status,created_at,kind) VALUES(?1,?2,?3,?4,'running',?5,?6)",params![id,plan.id,plan.name,serde_json::to_string(&plan.nodes).map_err(|_|"PLAN_DATA")?,now(),plan.kind]).map_err(db_error)?;
        for node in &plan.nodes {
            tx.execute("INSERT INTO plan_steps(run_id,node_id,title,status,created_at) VALUES(?1,?2,?3,'pending',?4)",params![id,node.id,node.title,now()]).map_err(db_error)?;
        }
        tx.commit().map_err(db_error)
    }
    pub fn plan_step(
        &mut self,
        run: &str,
        node: &str,
        status: &str,
        output: &str,
        error: Option<&str>,
        process: Option<&str>,
    ) -> Result<()> {
        self.ensure_usable()?;
        let finished = if ["pending", "running"].contains(&status) {
            None
        } else {
            Some(now())
        };
        self.conn.execute("UPDATE plan_steps SET status=?3,output=?4,error=?5,process_id=COALESCE(?6,process_id),finished_at=?7 WHERE run_id=?1 AND node_id=?2",params![run,node,status,output,error,process,finished]).map_err(db_error)?;
        Ok(())
    }
    pub fn plan_steps(&self, id: &str) -> Result<Vec<PlanStep>> {
        self.ensure_usable()?;
        self.conn.prepare("SELECT node_id,title,status,output,error,process_id FROM plan_steps WHERE run_id=?1 ORDER BY rowid").map_err(db_error)?.query_map([id],|r|Ok(PlanStep{node_id:r.get(0)?,title:r.get(1)?,status:r.get(2)?,output:r.get(3)?,error:r.get(4)?,process_id:r.get(5)?})).map_err(db_error)?.collect::<rusqlite::Result<_>>().map_err(db_error)
    }
    pub fn plan_finish(&mut self, id: &str, status: &str, summary: &str) -> Result<()> {
        self.ensure_usable()?;
        self.conn
            .execute(
                "UPDATE plan_runs SET status=?2,summary=?3,finished_at=?4 WHERE id=?1",
                params![id, status, summary, now()],
            )
            .map_err(db_error)?;
        self.auto_backup();
        Ok(())
    }
    pub fn execution_run(&self, id: &str) -> Result<crate::execution::types::RunRecord> {
        self.ensure_usable()?;
        execution::ExecutionRepository::get(&self.conn, id)
    }
}
