use super::*;
use crate::knowledge::*;
use rusqlite::params;
pub struct MemoryRepository;
impl MemoryRepository {
    pub fn search(
        conn: &Connection,
        query: &str,
        kind: Option<&str>,
        offset: u32,
    ) -> Result<Value> {
        if query.chars().count() > 200
            || offset > 1_000_000
            || kind.is_some_and(|k| !["memory", "knowledge", "person", "event"].contains(&k))
        {
            return Err("MEMORY_INPUT".into());
        }
        let pattern = format!(
            "%{}%",
            query
                .trim()
                .replace('\\', "\\\\")
                .replace('%', "\\%")
                .replace('_', "\\_")
        );
        let filter = r#"(?1 IS NULL OR kind=?1) AND (title LIKE ?2 ESCAPE '\' OR content LIKE ?2 ESCAPE '\' OR tags_json LIKE ?2 ESCAPE '\')"#;
        let total: i64 = conn
            .query_row(
                &format!("SELECT COUNT(*) FROM memories WHERE {filter}"),
                params![kind, pattern],
                |r| r.get(0),
            )
            .map_err(db_error)?;
        let mut records=conn.prepare(&format!("SELECT id,version,title,kind,content,tags_json,source_ref,created_at,updated_at FROM memories WHERE {filter} ORDER BY updated_at DESC,id LIMIT 50 OFFSET ?3")).map_err(db_error)?.query_map(params![kind,pattern,offset],|r|Ok(MemoryRecord{id:r.get(0)?,version:r.get(1)?,title:r.get(2)?,kind:r.get(3)?,content:r.get(4)?,tags:serde_json::from_str(&r.get::<_,String>(5)?).map_err(|e|rusqlite::Error::FromSqlConversionFailure(5,rusqlite::types::Type::Text,Box::new(e)))?,source_ref:r.get(6)?,created_at:r.get(7)?,updated_at:r.get(8)?,links:vec![]})).map_err(db_error)?.collect::<rusqlite::Result<Vec<_>>>().map_err(db_error)?;
        for record in &mut records {
            record.links=conn.prepare("SELECT m.id,m.title,l.label,0 FROM memory_links l JOIN memories m ON m.id=l.target_id WHERE l.source_id=?1 UNION ALL SELECT m.id,m.title,l.label,1 FROM memory_links l JOIN memories m ON m.id=l.source_id WHERE l.target_id=?1").map_err(db_error)?.query_map([&record.id],|r|Ok(MemoryLink{target_id:r.get(0)?,title:r.get(1)?,label:r.get(2)?,incoming:r.get(3)?})).map_err(db_error)?.collect::<rusqlite::Result<_>>().map_err(db_error)?;
        }
        Ok(json!({"items":records,"total":total}))
    }
    pub fn save(conn: &Connection, input: MemoryInput, source: Option<&str>) -> Result<String> {
        if input.title.trim().is_empty()
            || input.title.chars().count() > 120
            || input.content.trim().is_empty()
            || input.content.chars().count() > 32000
            || !["memory", "knowledge", "person", "event"].contains(&input.kind.as_str())
            || input.tags.len() > 20
            || input
                .tags
                .iter()
                .any(|t| t.trim().is_empty() || t.chars().count() > 40)
            || input.links.len() > 20
            || input
                .links
                .iter()
                .any(|l| l.label.trim().is_empty() || l.label.chars().count() > 80)
        {
            return Err("MEMORY_INPUT".into());
        }
        let id = input
            .id
            .clone()
            .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
        if input.links.iter().any(|l| l.target_id == id) {
            return Err("MEMORY_LINK".into());
        }
        let tags = serde_json::to_string(&input.tags).map_err(|_| "MEMORY_INPUT")?;
        if input.id.is_some() {
            if conn.execute("UPDATE memories SET title=?2,kind=?3,content=?4,tags_json=?5,version=version+1,updated_at=?6 WHERE id=?1 AND version=?7",params![id,input.title.trim(),input.kind,input.content,tags,now(),input.version]).map_err(db_error)?!=1{return Err("MEMORY_CONFLICT".into());}
            conn.execute("DELETE FROM memory_links WHERE source_id=?1", [&id])
                .map_err(db_error)?;
        } else {
            conn.execute("INSERT INTO memories(id,title,kind,content,tags_json,source_ref,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?7)",params![id,input.title.trim(),input.kind,input.content,tags,source,now()]).map_err(db_error)?;
        }
        for link in input.links {
            conn.execute("INSERT INTO memory_links(source_id,target_id,label,created_at) VALUES(?1,?2,?3,?4)",params![id,link.target_id,link.label.trim(),now()]).map_err(db_error)?;
        }
        Ok(id)
    }
}
impl Database {
    pub fn memory_search(&self, query: &str, kind: Option<&str>, offset: u32) -> Result<Value> {
        self.ensure_usable()?;
        MemoryRepository::search(&self.conn, query, kind, offset)
    }
    pub fn memory_save(&mut self, input: MemoryInput, source: Option<&str>) -> Result<String> {
        self.ensure_usable()?;
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(db_error)?;
        let id = MemoryRepository::save(&tx, input, source)?;
        tx.commit().map_err(db_error)?;
        self.auto_backup();
        Ok(id)
    }
    pub fn memory_request(&mut self, request: MemoryRequest) -> Result<Value> {
        self.ensure_usable()?;
        match request {
            MemoryRequest::Search {
                query,
                kind,
                offset,
            } => self.memory_search(&query, kind.as_deref(), offset),
            MemoryRequest::Save(input) => Ok(json!(self.memory_save(input, None)?)),
            MemoryRequest::Delete { id, version } => {
                if self
                    .conn
                    .execute(
                        "DELETE FROM memories WHERE id=?1 AND version=?2",
                        params![id, version],
                    )
                    .map_err(db_error)?
                    != 1
                {
                    return Err("MEMORY_CONFLICT".into());
                }
                self.auto_backup();
                Ok(Value::Null)
            }
            MemoryRequest::SaveResult {
                run_id,
                node_id,
                title,
            } => {
                let step = self
                    .plan_steps(&run_id)?
                    .into_iter()
                    .find(|s| s.node_id == node_id && s.status == "success")
                    .ok_or("MEMORY_RESULT")?;
                let input = MemoryInput {
                    id: None,
                    version: None,
                    title,
                    kind: "memory".into(),
                    content: step.output,
                    tags: vec![],
                    links: vec![],
                };
                Ok(json!(self.memory_save(
                    input,
                    Some(&format!("plan:{run_id}:{node_id}"))
                )?))
            }
        }
    }
}
