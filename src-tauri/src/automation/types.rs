use serde::{Deserialize, Serialize};
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ScheduleInput {
    pub id: Option<String>,
    pub version: Option<i64>,
    pub name: String,
    pub plan_id: String,
    pub enabled: bool,
    pub interval_seconds: i64,
    pub missed_policy: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Schedule {
    pub id: String,
    pub version: i64,
    pub name: String,
    pub plan_id: String,
    pub plan_version: i64,
    pub enabled: bool,
    pub interval_seconds: i64,
    pub missed_policy: String,
    pub next_run_at: String,
    pub updated_at: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleRun {
    pub id: String,
    pub schedule_id: Option<String>,
    pub name: String,
    pub scheduled_at: String,
    pub status: String,
    pub plan_run_id: Option<String>,
    pub error: Option<String>,
    pub created_at: String,
    pub finished_at: Option<String>,
}
#[derive(Deserialize)]
#[serde(
    tag = "action",
    content = "payload",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum ScheduleRequest {
    Overview,
    History {
        cursor: Option<crate::database::history::HistoryCursor>,
    },
    Save(ScheduleInput),
    Delete {
        id: String,
        version: i64,
    },
}
