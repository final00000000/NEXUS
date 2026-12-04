pub mod credentials;
#[cfg(test)]
mod tests;
pub mod transport;

use crate::database::Result;
use serde::{Deserialize, Serialize};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use tokio::sync::watch;

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ModelOptions {
    pub max_output_tokens: u32,
    pub system_prompt: String,
    pub supports_system: bool,
}
impl Default for ModelOptions {
    fn default() -> Self {
        Self {
            max_output_tokens: 1024,
            system_prompt: String::new(),
            supports_system: true,
        }
    }
}
impl ModelOptions {
    pub fn validate(&self) -> Result<()> {
        if !(1..=32768).contains(&self.max_output_tokens)
            || self.system_prompt.chars().count() > 8000
        {
            return Err("MODEL_OPTIONS".into());
        }
        Ok(())
    }
}
#[derive(Deserialize)]
#[serde(
    tag = "action",
    content = "payload",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum ModelRequest {
    Overview,
    SaveOptions {
        model_id: String,
        version: i64,
        options: ModelOptions,
    },
    Select {
        model_id: String,
    },
    SetCredential {
        model_id: String,
        version: i64,
        secret: String,
    },
    DeleteCredential {
        model_id: String,
        version: i64,
    },
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CallInput {
    pub model_id: String,
    pub kind: String,
    pub prompt: String,
}
impl CallInput {
    pub fn validate(&self) -> Result<()> {
        if !["test", "generate"].contains(&self.kind.as_str())
            || (self.kind == "generate" && self.prompt.trim().is_empty())
            || self.prompt.chars().count() > 16000
        {
            return Err("MODEL_INPUT".into());
        }
        Ok(())
    }
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CallRecord {
    pub id: String,
    pub model_id: String,
    pub kind: String,
    pub status: String,
    pub input_tokens: Option<i64>,
    pub output_tokens: Option<i64>,
    pub duration_ms: Option<i64>,
    pub error_code: Option<String>,
    pub created_at: String,
    pub finished_at: Option<String>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CallResult {
    pub call_id: String,
    pub text: String,
    pub input_tokens: Option<i64>,
    pub output_tokens: Option<i64>,
    pub duration_ms: i64,
}
/// One explicit model operation at a time; DB reads stay available during HTTP.
#[derive(Clone, Default)]
pub struct RuntimeGate {
    busy: Arc<AtomicBool>,
    cancel: Arc<Mutex<Option<watch::Sender<bool>>>>,
}
pub struct Lease {
    gate: RuntimeGate,
}
impl Drop for Lease {
    fn drop(&mut self) {
        if let Ok(mut c) = self.gate.cancel.lock() {
            *c = None;
        }
        self.gate.busy.store(false, Ordering::Release);
    }
}
impl RuntimeGate {
    pub fn is_active(&self) -> bool {
        self.busy.load(Ordering::Acquire)
    }
    pub fn acquire(&self) -> Result<Lease> {
        self.busy
            .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .map_err(|_| "MODEL_BUSY")?;
        Ok(Lease { gate: self.clone() })
    }
    pub fn cancellation(&self) -> Result<watch::Receiver<bool>> {
        let (tx, rx) = watch::channel(false);
        *self.cancel.lock().map_err(|_| "MODEL_LOCK")? = Some(tx);
        Ok(rx)
    }
    pub fn cancel(&self) -> Result<()> {
        let c = self.cancel.lock().map_err(|_| "MODEL_LOCK")?;
        c.as_ref()
            .ok_or("MODEL_IDLE")?
            .send(true)
            .map_err(|_| "MODEL_IDLE".to_owned())
    }
}
