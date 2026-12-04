use serde::{Deserialize, Serialize};

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct StartInput {
    pub title: String,
    pub kind: String,
    pub cwd: String,
    #[serde(default)]
    pub prompt: String,
    pub task_id: Option<String>,
    pub agent_id: Option<String>,
    #[serde(default = "default_timeout")]
    pub timeout_seconds: u64,
}
fn default_timeout() -> u64 {
    900
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RunRecord {
    pub id: String,
    pub task_id: Option<String>,
    pub agent_id: Option<String>,
    pub title: String,
    pub kind: String,
    pub cwd: String,
    pub status: String,
    pub pid: Option<u32>,
    pub exit_code: Option<u32>,
    pub error: Option<String>,
    pub created_at: String,
    pub finished_at: Option<String>,
    pub duration_ms: Option<i64>,
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunLog {
    pub seq: i64,
    pub run_id: String,
    pub content: String,
    pub created_at: String,
}

#[derive(Deserialize)]
#[serde(
    tag = "action",
    content = "payload",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum ExecutionRequest {
    Overview,
    Record {
        id: String,
    },
    History {
        cursor: Option<crate::database::history::HistoryCursor>,
    },
    Statistics {
        days: u32,
    },
    Start(StartInput),
    Cancel {
        id: String,
    },
    Write {
        id: String,
        text: String,
    },
    Resize {
        id: String,
        cols: u16,
        rows: u16,
    },
    Logs {
        id: String,
        after: i64,
    },
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeEvent {
    pub id: String,
    pub kind: RuntimeEventKind,
}

#[derive(Clone, Copy, Serialize, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum RuntimeEventKind {
    Changed,
    Output,
    RecordError,
    Plan,
    PlansChanged,
    Schedule,
    Model,
    Restored,
}
