use super::{
    repositories::{ModelRepository, SettingsRepository},
    *,
};
use crate::model_runtime::{credentials, CallInput, CallRecord, ModelOptions, ModelRequest};
use rusqlite::{params, OptionalExtension};
use zeroize::Zeroizing;

pub struct PreparedCall {
    pub id: String,
    pub model: ModelConfig,
    pub options: ModelOptions,
    pub secret: Option<Zeroizing<String>>,
}
pub struct ModelRuntimeRepository;
impl ModelRuntimeRepository {
    fn save_options(
        conn: &Connection,
        model_id: &str,
        version: i64,
        options: &ModelOptions,
    ) -> Result<()> {
        let count=conn.execute("UPDATE model_configs SET version=version+1,updated_at=?3 WHERE id=?1 AND version=?2",params![model_id,version,now()]).map_err(db_error)?;
        if count != 1 {
            return Err("MODEL_CONFLICT".into());
        }
        conn.execute("INSERT INTO model_options(model_id,max_output_tokens,system_prompt,supports_system,updated_at) VALUES(?1,?2,?3,?4,?5) ON CONFLICT(model_id) DO UPDATE SET max_output_tokens=excluded.max_output_tokens,system_prompt=excluded.system_prompt,supports_system=excluded.supports_system,updated_at=excluded.updated_at",params![model_id,options.max_output_tokens,options.system_prompt,options.supports_system,now()]).map_err(db_error)?;
        Ok(())
    }
    fn set_reference(
        conn: &Connection,
        id: &str,
        version: i64,
        reference: Option<&str>,
    ) -> Result<()> {
        let count=conn.execute("UPDATE model_configs SET credential_ref=?2,version=version+1,updated_at=?3 WHERE id=?1 AND version=?4",params![id,reference,now(),version]).map_err(db_error)?;
        if count != 1 {
            Err("MODEL_CONFLICT".into())
        } else {
            Ok(())
        }
    }
    fn start(conn: &Connection, id: &str, model_id: &str, kind: &str) -> Result<()> {
        conn.execute("INSERT INTO model_calls(id,model_id,kind,status,created_at) VALUES(?1,?2,?3,'running',?4)",params![id,model_id,kind,now()]).map_err(db_error)?;
        Ok(())
    }
    fn finish(
        conn: &Connection,
        id: &str,
        result: &std::result::Result<crate::model_runtime::transport::Generated, String>,
        duration: i64,
    ) -> Result<()> {
        let model_id: String = conn
            .query_row(
                "SELECT model_id FROM model_calls WHERE id=?1 AND status='running'",
                [id],
                |r| r.get(0),
            )
            .map_err(db_error)?;
        let (status, input, output, error) = match result {
            Ok(g) => ("success", g.input_tokens, g.output_tokens, None),
            Err(e) => (
                if e == "MODEL_CANCELLED" {
                    "cancelled"
                } else {
                    "failed"
                },
                None,
                None,
                Some(e.as_str()),
            ),
        };
        conn.execute("UPDATE model_calls SET status=?2,input_tokens=?3,output_tokens=?4,duration_ms=?5,error_code=?6,finished_at=?7 WHERE id=?1",params![id,status,input,output,duration,error,now()]).map_err(db_error)?;
        conn.execute("INSERT INTO token_usage(id,model_id,input_tokens,output_tokens,duration_ms,success,created_at,usage_reported) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)",params![id,model_id,input.unwrap_or(0),output.unwrap_or(0),duration,result.is_ok(),now(),input.is_some()&&output.is_some()]).map_err(db_error)?;
        Ok(())
    }
    fn model(conn: &Connection, id: &str) -> Result<ModelConfig> {
        ModelRepository::list(conn)?
            .into_iter()
            .find(|m| m.id == id)
            .ok_or("MODEL_NOT_FOUND".into())
    }
    fn options(conn: &Connection, id: &str) -> Result<ModelOptions> {
        Ok(conn.query_row("SELECT max_output_tokens,system_prompt,supports_system FROM model_options WHERE model_id=?1",[id],|r|Ok(ModelOptions{max_output_tokens:r.get(0)?,system_prompt:r.get(1)?,supports_system:r.get(2)?})).optional().map_err(db_error)?.unwrap_or_default())
    }
    fn reference(model: &ModelConfig) -> Result<Option<&str>> {
        let prefix = format!(
            "{}/",
            credentials::reference(&model.id, &model.base_url, &model.provider)
        );
        match model.credential_ref.as_deref() {
            Some(r)
                if r.strip_prefix(&prefix)
                    .is_some_and(|id| uuid::Uuid::parse_str(id).is_ok()) =>
            {
                Ok(Some(r))
            }
            Some(_) => Err("CREDENTIAL_REFERENCE".into()),
            None => Ok(None),
        }
    }
    pub fn interrupted(conn: &Connection) -> Result<()> {
        conn.execute("UPDATE model_calls SET status='interrupted',error_code='MODEL_INTERRUPTED',finished_at=?1 WHERE status='running'",[now()]).map_err(db_error)?;
        Ok(())
    }
    fn records(conn: &Connection) -> Result<Vec<CallRecord>> {
        conn.prepare("SELECT id,model_id,kind,status,input_tokens,output_tokens,duration_ms,error_code,created_at,finished_at FROM model_calls ORDER BY created_at DESC,id DESC LIMIT 100").map_err(db_error)?
            .query_map([],|r|Ok(CallRecord{id:r.get(0)?,model_id:r.get(1)?,kind:r.get(2)?,status:r.get(3)?,input_tokens:r.get(4)?,output_tokens:r.get(5)?,duration_ms:r.get(6)?,error_code:r.get(7)?,created_at:r.get(8)?,finished_at:r.get(9)?})).map_err(db_error)?.collect::<rusqlite::Result<_>>().map_err(db_error)
    }
}
impl Database {
    pub fn model_request(&mut self, request: ModelRequest) -> Result<Value> {
        self.ensure_usable()?;
        match request {
            ModelRequest::Overview => {
                let mut models = vec![];
                for model in ModelRepository::list(&self.conn)? {
                    let (configured, credential_error) =
                        match ModelRuntimeRepository::reference(&model)
                            .and_then(|r| r.map(credentials::read).transpose().map(|s| s.flatten()))
                        {
                            Ok(key) => (key.is_some(), None),
                            Err(code) => (false, Some(code)),
                        };
                    models.push(json!({"modelId":model.id,"configured":configured,"credentialError":credential_error,"options":ModelRuntimeRepository::options(&self.conn,&model.id)?}));
                }
                let active = SettingsRepository::get(&self.conn, "activeModelId")?
                    .filter(|v| models.iter().any(|m| m["modelId"] == *v));
                Ok(
                    json!({"models":models,"activeModelId":active,"calls":ModelRuntimeRepository::records(&self.conn)?}),
                )
            }
            ModelRequest::Select { model_id } => {
                let model = ModelRuntimeRepository::model(&self.conn, &model_id)?;
                if !model.enabled {
                    return Err("MODEL_DISABLED".into());
                }
                SettingsRepository::set(&self.conn, "activeModelId", &json!(model_id))?;
                self.auto_backup();
                Ok(Value::Null)
            }
            ModelRequest::SaveOptions {
                model_id,
                version,
                options,
            } => {
                options.validate()?;
                let tx = self
                    .conn
                    .transaction_with_behavior(TransactionBehavior::Immediate)
                    .map_err(db_error)?;
                ModelRuntimeRepository::save_options(&tx, &model_id, version, &options)?;
                tx.commit().map_err(db_error)?;
                self.auto_backup();
                Ok(Value::Null)
            }
            ModelRequest::SetCredential {
                model_id,
                version,
                secret,
            } => {
                let secret = Zeroizing::new(secret);
                let model = ModelRuntimeRepository::model(&self.conn, &model_id)?;
                crate::model_runtime::transport::endpoint(&model)?;
                if model.version != version {
                    return Err("MODEL_CONFLICT".into());
                }
                let reference = format!(
                    "{}/{}",
                    credentials::reference(&model.id, &model.base_url, &model.provider),
                    uuid::Uuid::new_v4()
                );
                credentials::write(&reference, &secret)?;
                if let Err(e) = ModelRuntimeRepository::set_reference(
                    &self.conn,
                    &model_id,
                    version,
                    Some(&reference),
                ) {
                    credentials::delete(&reference)?;
                    return Err(e);
                }
                // Retain old versions for DB backups; explicit removal invalidates the current reference only.
                self.auto_backup();
                Ok(Value::Null)
            }
            ModelRequest::DeleteCredential { model_id, version } => {
                let model = ModelRuntimeRepository::model(&self.conn, &model_id)?;
                if model.version != version {
                    return Err("MODEL_CONFLICT".into());
                }
                if let Some(reference) = ModelRuntimeRepository::reference(&model)? {
                    credentials::delete(reference)?;
                }
                ModelRuntimeRepository::set_reference(&self.conn, &model_id, version, None)?;
                self.auto_backup();
                Ok(Value::Null)
            }
        }
    }
    pub fn prepare_model_call(&mut self, input: &CallInput) -> Result<PreparedCall> {
        self.ensure_usable()?;
        input.validate()?;
        let model = ModelRuntimeRepository::model(&self.conn, &input.model_id)?;
        if !model.enabled {
            return Err("MODEL_DISABLED".into());
        }
        crate::model_runtime::transport::endpoint(&model)?;
        let secret = match ModelRuntimeRepository::reference(&model)? {
            Some(r) => Some(credentials::read(r)?.ok_or("CREDENTIAL_MISSING")?),
            None => None,
        };
        if secret.is_none() && model.provider != "custom" {
            return Err("CREDENTIAL_MISSING".into());
        }
        let options = ModelRuntimeRepository::options(&self.conn, &model.id)?;
        let id = uuid::Uuid::new_v4().to_string();
        ModelRuntimeRepository::start(&self.conn, &id, &model.id, &input.kind)?;
        Ok(PreparedCall {
            id,
            model,
            options,
            secret,
        })
    }
    pub fn finish_model_call(
        &mut self,
        id: &str,
        result: &std::result::Result<crate::model_runtime::transport::Generated, String>,
        duration: i64,
    ) -> Result<()> {
        self.ensure_usable()?;
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(db_error)?;
        ModelRuntimeRepository::finish(&tx, id, result, duration)?;
        tx.commit().map_err(db_error)?;
        self.auto_backup();
        Ok(())
    }
}
