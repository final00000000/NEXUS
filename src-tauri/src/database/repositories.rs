use super::models::*;
use super::{db_error, now, Result};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};

fn text(value: &str, max: usize, required: bool) -> Result<()> {
    if value.encode_utf16().count() > max || (required && value.trim().is_empty()) {
        return Err("VALIDATION: 字段为空或超出允许长度。".into());
    }
    Ok(())
}
fn changed(count: usize) -> Result<()> {
    if count != 1 {
        Err("CONFLICT: 记录已变更或不存在，请刷新后重试。".into())
    } else {
        Ok(())
    }
}
fn identity(id: &Option<String>, version: Option<i64>) -> Result<(String, bool)> {
    match (id, version) {
        (Some(id), Some(v)) if v > 0 && !id.is_empty() && id.len() <= 128 => {
            Ok((id.clone(), false))
        }
        (None, None) => Ok((uuid::Uuid::new_v4().to_string(), true)),
        _ => Err("VALIDATION: 记录标识与版本不匹配。".into()),
    }
}

pub struct SettingsRepository;
impl SettingsRepository {
    pub fn get(conn: &Connection, key: &str) -> Result<Option<Value>> {
        let raw: Option<String> = conn
            .query_row("SELECT value FROM app_settings WHERE key=?1", [key], |r| {
                r.get(0)
            })
            .optional()
            .map_err(db_error)?;
        raw.map(|v| serde_json::from_str(&v).map_err(|_| "DATA_INVALID: 设置 JSON 损坏。".into()))
            .transpose()
    }
    pub fn set(conn: &Connection, key: &str, value: &Value) -> Result<()> {
        if ![
            "workspaceName",
            "preferences",
            "autoBackup",
            "legacyImport",
            "activeModelId",
        ]
        .contains(&key)
        {
            return Err("VALIDATION: 设置键不在白名单。".into());
        }
        conn.execute("INSERT INTO app_settings(id,key,value,created_at,updated_at,version) VALUES(?1,?1,?2,?3,?3,1) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,version=app_settings.version+1",params![key,value.to_string(),now()]).map_err(db_error)?;
        Ok(())
    }
}

pub struct ModelRepository;
impl ModelRepository {
    pub fn list(conn: &Connection) -> Result<Vec<ModelConfig>> {
        conn.prepare("SELECT id,name,provider,base_url,model_name,enabled,credential_ref,created_at,updated_at,version FROM model_configs ORDER BY created_at DESC,id").map_err(db_error)?
            .query_map([], |r|Ok(ModelConfig{id:r.get(0)?,name:r.get(1)?,provider:r.get(2)?,base_url:r.get(3)?,model_name:r.get(4)?,enabled:r.get(5)?,credential_ref:r.get(6)?,created_at:r.get(7)?,updated_at:r.get(8)?,version:r.get(9)?})).map_err(db_error)?.collect::<rusqlite::Result<_>>().map_err(db_error)
    }
    pub fn save(conn: &Connection, input: &ModelInput) -> Result<String> {
        text(&input.name, 80, true)?;
        text(&input.model_name, 120, true)?;
        text(&input.base_url, 2048, true)?;
        if !["gemini", "openai", "custom"].contains(&input.provider.as_str()) {
            return Err("VALIDATION: 模型协议不受支持。".into());
        }
        let url = tauri::Url::parse(&input.base_url).map_err(|_| "VALIDATION: Base URL 无效。")?;
        if !["http", "https"].contains(&url.scheme())
            || url.host_str().is_none()
            || !url.username().is_empty()
            || url.password().is_some()
            || url.query().is_some()
            || url.fragment().is_some()
        {
            return Err(
                "VALIDATION: 端点必须为 HTTP(S)，禁止包含账号、密钥查询参数或片段。".into(),
            );
        }
        let (id, create) = identity(&input.id, input.version)?;
        let stamp = now();
        if !create {
            let previous = Self::list(conn)?
                .into_iter()
                .find(|m| m.id == id)
                .ok_or("CONFLICT: 模型不存在。")?;
            // A credential is scoped to its endpoint. Never send it to an edited destination.
            if previous.base_url != input.base_url.trim() || previous.provider != input.provider {
                conn.execute(
                    "UPDATE model_configs SET credential_ref=NULL WHERE id=?1 AND version=?2",
                    params![id, input.version],
                )
                .map_err(db_error)?;
            }
        }
        if create {
            conn.execute("INSERT INTO model_configs(id,name,provider,base_url,model_name,enabled,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?7)", params![id,input.name.trim(),input.provider,input.base_url.trim(),input.model_name.trim(),input.enabled,stamp]).map_err(db_error)?;
        } else {
            changed(conn.execute("UPDATE model_configs SET name=?2,provider=?3,base_url=?4,model_name=?5,enabled=?6,updated_at=?7,version=version+1 WHERE id=?1 AND version=?8",params![id,input.name.trim(),input.provider,input.base_url.trim(),input.model_name.trim(),input.enabled,stamp,input.version]).map_err(db_error)?)?;
        }
        Ok(id)
    }
    pub fn delete(conn: &Connection, id: &str, version: i64) -> Result<()> {
        changed(
            conn.execute(
                "DELETE FROM model_configs WHERE id=?1 AND version=?2",
                params![id, version],
            )
            .map_err(db_error)?,
        )
    }
}
pub struct AgentRepository;
impl AgentRepository {
    pub fn list(conn: &Connection) -> Result<Vec<Agent>> {
        conn.prepare("SELECT id,name,description,agent_type,model_id,status,config_json,created_at,updated_at,version FROM agents ORDER BY created_at DESC,id").map_err(db_error)?
            .query_map([], |r|Ok(Agent{id:r.get(0)?,name:r.get(1)?,description:r.get(2)?,agent_type:r.get(3)?,model_id:r.get(4)?,status:r.get(5)?,config_json:r.get(6)?,created_at:r.get(7)?,updated_at:r.get(8)?,version:r.get(9)?})).map_err(db_error)?.collect::<rusqlite::Result<_>>().map_err(db_error)
    }
    pub fn save(conn: &Connection, input: &AgentInput) -> Result<String> {
        text(&input.name, 80, true)?;
        text(&input.description, 2000, false)?;
        if !["codex", "gemini", "custom"].contains(&input.agent_type.as_str())
            || !["offline", "disabled"].contains(&input.status.as_str())
        {
            return Err("VALIDATION: Agent 类型或状态无效；当前不允许伪造在线状态。".into());
        }
        let (id, create) = identity(&input.id, input.version)?;
        let stamp = now();
        if create {
            conn.execute("INSERT INTO agents(id,name,description,agent_type,model_id,status,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?7)",params![id,input.name.trim(),input.description,input.agent_type,input.model_id,input.status,stamp]).map_err(db_error)?;
        } else {
            changed(conn.execute("UPDATE agents SET name=?2,description=?3,agent_type=?4,model_id=?5,status=?6,updated_at=?7,version=version+1 WHERE id=?1 AND version=?8",params![id,input.name.trim(),input.description,input.agent_type,input.model_id,input.status,stamp,input.version]).map_err(db_error)?)?;
        }
        Ok(id)
    }
    pub fn delete(conn: &Connection, id: &str, version: i64) -> Result<()> {
        changed(
            conn.execute(
                "DELETE FROM agents WHERE id=?1 AND version=?2",
                params![id, version],
            )
            .map_err(db_error)?,
        )
    }
}
pub struct TaskRepository;
impl TaskRepository {
    pub fn list(conn: &Connection) -> Result<Vec<Value>> {
        conn.prepare("SELECT id,title,description,target,status,created_at,updated_at,version,priority,agent_id,started_at,finished_at FROM tasks ORDER BY created_at DESC,id").map_err(db_error)?
            .query_map([],|r|Ok(json!({"id":r.get::<_,String>(0)?,"title":r.get::<_,String>(1)?,"description":r.get::<_,String>(2)?,"target":r.get::<_,String>(3)?,"status":r.get::<_,String>(4)?,"createdAt":r.get::<_,String>(5)?,"updatedAt":r.get::<_,String>(6)?,"version":r.get::<_,i64>(7)?,"priority":r.get::<_,String>(8)?,"agentId":r.get::<_,Option<String>>(9)?,"startedAt":r.get::<_,Option<String>>(10)?,"finishedAt":r.get::<_,Option<String>>(11)?}))).map_err(db_error)?.collect::<rusqlite::Result<_>>().map_err(db_error)
    }
    pub fn save(conn: &Connection, t: &Value) -> Result<()> {
        if !t["agentId"].is_null() && !t["agentId"].is_string() {
            return Err("VALIDATION: Agent 标识无效。".into());
        }
        if !t["priority"].is_null() && !t["priority"].is_string() {
            return Err("VALIDATION: 优先级无效。".into());
        }
        let s = |key: &str| t[key].as_str().unwrap_or("");
        let priority = t["priority"].as_str().unwrap_or("normal");
        if !["low", "normal", "high"].contains(&priority) {
            return Err("VALIDATION: 优先级无效。".into());
        }
        conn.execute("INSERT INTO tasks(id,title,description,target,status,created_at,updated_at,version,priority,agent_id) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10) ON CONFLICT(id) DO UPDATE SET title=excluded.title,description=excluded.description,target=excluded.target,status=excluded.status,updated_at=excluded.updated_at,version=excluded.version,priority=excluded.priority,agent_id=excluded.agent_id",params![s("id"),s("title"),s("description"),s("target"),s("status"),s("createdAt"),s("updatedAt"),t["version"].as_i64(),priority,t["agentId"].as_str()]).map_err(db_error)?;
        Ok(())
    }
    pub fn delete(conn: &Connection, id: &str) -> Result<()> {
        conn.execute("DELETE FROM tasks WHERE id=?1", [id])
            .map_err(db_error)?;
        Ok(())
    }
}
pub struct TaskLogRepository;
impl TaskLogRepository {
    pub fn list(conn: &Connection, id: &str) -> Result<Vec<TaskLog>> {
        conn.prepare("SELECT id,task_id,log_level,content,created_at FROM task_logs WHERE task_id=?1 ORDER BY created_at DESC,id LIMIT 500").map_err(db_error)?
            .query_map([id],|r|Ok(TaskLog{id:r.get(0)?,task_id:r.get(1)?,log_level:r.get(2)?,content:r.get(3)?,created_at:r.get(4)?})).map_err(db_error)?.collect::<rusqlite::Result<_>>().map_err(db_error)
    }
    // Runtime-only writer: not exposed to the webview. Callers must redact process output.
    pub fn append(conn: &Connection, log: &TaskLog) -> Result<()> {
        text(&log.content, 8000, false)?;
        conn.execute(
            "INSERT INTO task_logs(id,task_id,log_level,content,created_at) VALUES(?1,?2,?3,?4,?5)",
            params![
                log.id,
                log.task_id,
                log.log_level,
                log.content,
                log.created_at
            ],
        )
        .map_err(db_error)?;
        Ok(())
    }
}
pub struct ConversationRepository;
impl ConversationRepository {
    pub fn list(conn: &Connection) -> Result<Vec<Conversation>> {
        conn.prepare("SELECT id,title,agent_id,created_at,updated_at,version FROM conversations ORDER BY updated_at DESC,id").map_err(db_error)?
            .query_map([],|r|Ok(Conversation{id:r.get(0)?,title:r.get(1)?,agent_id:r.get(2)?,created_at:r.get(3)?,updated_at:r.get(4)?,version:r.get(5)?})).map_err(db_error)?.collect::<rusqlite::Result<_>>().map_err(db_error)
    }
    pub fn save(conn: &Connection, input: &ConversationInput) -> Result<String> {
        text(&input.title, 120, true)?;
        let (id, create) = identity(&input.id, input.version)?;
        let stamp = now();
        if create {
            conn.execute("INSERT INTO conversations(id,title,agent_id,created_at,updated_at) VALUES(?1,?2,?3,?4,?4)",params![id,input.title.trim(),input.agent_id,stamp]).map_err(db_error)?;
        } else {
            changed(conn.execute("UPDATE conversations SET title=?2,agent_id=?3,updated_at=?4,version=version+1 WHERE id=?1 AND version=?5",params![id,input.title.trim(),input.agent_id,stamp,input.version]).map_err(db_error)?)?;
        }
        Ok(id)
    }
    pub fn delete(conn: &Connection, id: &str, version: i64) -> Result<()> {
        changed(
            conn.execute(
                "DELETE FROM conversations WHERE id=?1 AND version=?2",
                params![id, version],
            )
            .map_err(db_error)?,
        )
    }
}
pub struct MessageRepository;
impl MessageRepository {
    pub fn update(conn: &Connection, id: &str, content: &str) -> Result<()> {
        text(content, 16000, true)?;
        changed(
            conn.execute(
                "UPDATE messages SET content=?2 WHERE id=?1 AND role='user'",
                params![id, content],
            )
            .map_err(db_error)?,
        )?;
        conn.execute("UPDATE conversations SET updated_at=?2,version=version+1 WHERE id=(SELECT conversation_id FROM messages WHERE id=?1)",params![id,now()]).map_err(db_error)?;
        Ok(())
    }
    pub fn list(conn: &Connection, id: &str) -> Result<Vec<Message>> {
        conn.prepare("SELECT id,conversation_id,role,content,token_input,token_output,created_at FROM (SELECT rowid AS seq,* FROM messages WHERE conversation_id=?1 ORDER BY rowid DESC LIMIT 500) ORDER BY seq").map_err(db_error)?
            .query_map([id],|r|Ok(Message{id:r.get(0)?,conversation_id:r.get(1)?,role:r.get(2)?,content:r.get(3)?,token_input:r.get(4)?,token_output:r.get(5)?,created_at:r.get(6)?})).map_err(db_error)?.collect::<rusqlite::Result<_>>().map_err(db_error)
    }
    pub fn append(conn: &Connection, input: &MessageInput) -> Result<String> {
        text(&input.content, 16000, true)?;
        let id = uuid::Uuid::new_v4().to_string();
        let stamp = now();
        conn.execute("INSERT INTO messages(id,conversation_id,role,content,created_at) VALUES(?1,?2,'user',?3,?4)",params![id,input.conversation_id,input.content,stamp]).map_err(db_error)?;
        conn.execute(
            "UPDATE conversations SET updated_at=?2,version=version+1 WHERE id=?1",
            params![input.conversation_id, stamp],
        )
        .map_err(db_error)?;
        Ok(id)
    }
    pub fn delete(conn: &Connection, id: &str) -> Result<()> {
        conn.execute("UPDATE conversations SET updated_at=?2,version=version+1 WHERE id=(SELECT conversation_id FROM messages WHERE id=?1)",params![id,now()]).map_err(db_error)?;
        changed(
            conn.execute("DELETE FROM messages WHERE id=?1", [id])
                .map_err(db_error)?,
        )
    }
}
pub struct TokenUsageRepository;
impl TokenUsageRepository {
    // Only the future model runtime (and integration tests) can write real call records.
    pub fn append(conn: &Connection, usage: &TokenUsage) -> Result<()> {
        let stamp = chrono::DateTime::parse_from_rfc3339(&usage.created_at)
            .map_err(|_| "VALIDATION: 调用时间无效。")?
            .with_timezone(&chrono::Utc)
            .to_rfc3339_opts(chrono::SecondsFormat::Millis, true);
        conn.execute("INSERT INTO token_usage(id,model_id,task_id,input_tokens,output_tokens,duration_ms,success,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)",params![usage.id,usage.model_id,usage.task_id,usage.input_tokens,usage.output_tokens,usage.duration_ms,usage.success,stamp]).map_err(db_error)?;
        Ok(())
    }
    pub fn summary(conn: &Connection, days: u32) -> Result<AnalyticsSummary> {
        if ![7, 30].contains(&days) {
            return Err("VALIDATION: 统计范围只能为 7 或 30 天。".into());
        }
        let today = chrono::Utc::now().date_naive();
        let start = (today - chrono::Duration::days(i64::from(days) - 1)).to_string();
        let end = (today + chrono::Duration::days(1)).to_string();
        let mut result=conn.query_row("SELECT COUNT(*),COALESCE(SUM(input_tokens),0),COALESCE(SUM(output_tokens),0),AVG(success)*100.0,AVG(duration_ms),COALESCE(SUM(1-usage_reported),0) FROM token_usage WHERE created_at>=?1 AND created_at<?2",params![start,end],|r|Ok(AnalyticsSummary{unreported_calls:r.get(5)?,calls:r.get(0)?,input_tokens:r.get(1)?,output_tokens:r.get(2)?,success_rate:r.get(3)?,average_duration_ms:r.get(4)?,trend:vec![],ranking:vec![]})).map_err(db_error)?;
        for offset in 0..days {
            let date = (today - chrono::Duration::days(i64::from(days - offset) - 1)).to_string();
            let (input,output)=conn.query_row("SELECT COALESCE(SUM(input_tokens),0),COALESCE(SUM(output_tokens),0) FROM token_usage WHERE substr(created_at,1,10)=?1",[&date],|r|Ok((r.get(0)?,r.get(1)?))).map_err(db_error)?;
            result.trend.push(UsagePoint {
                date,
                input_tokens: input,
                output_tokens: output,
            });
        }
        result.ranking=conn.prepare("SELECT m.id,m.name,COUNT(*),SUM(u.input_tokens+u.output_tokens) FROM token_usage u JOIN model_configs m ON m.id=u.model_id WHERE u.created_at>=?1 AND u.created_at<?2 GROUP BY m.id ORDER BY SUM(u.input_tokens+u.output_tokens) DESC LIMIT 20").map_err(db_error)?
            .query_map(params![start,end],|r|Ok(ModelRank{id:r.get(0)?,name:r.get(1)?,calls:r.get(2)?,tokens:r.get(3)?})).map_err(db_error)?.collect::<rusqlite::Result<_>>().map_err(db_error)?;
        Ok(result)
    }
}
