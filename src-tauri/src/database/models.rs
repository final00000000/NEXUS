use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
#[serde(
    tag = "action",
    content = "payload",
    rename_all = "camelCase",
    deny_unknown_fields
)]
pub enum RecoveryRequest {
    List,
    Restore { id: String, confirmation: String },
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ModelInput {
    pub id: Option<String>,
    pub version: Option<i64>,
    pub name: String,
    pub provider: String,
    pub base_url: String,
    pub model_name: String,
    pub enabled: bool,
}
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ModelConfig {
    pub id: String,
    pub name: String,
    pub provider: String,
    pub base_url: String,
    pub model_name: String,
    pub enabled: bool,
    pub credential_ref: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub version: i64,
}
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AgentInput {
    pub id: Option<String>,
    pub version: Option<i64>,
    pub name: String,
    pub description: String,
    pub agent_type: String,
    pub model_id: Option<String>,
    pub status: String,
}
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Agent {
    pub id: String,
    pub name: String,
    pub description: String,
    pub agent_type: String,
    pub model_id: Option<String>,
    pub status: String,
    pub config_json: String,
    pub created_at: String,
    pub updated_at: String,
    pub version: i64,
}
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ConversationInput {
    pub id: Option<String>,
    pub version: Option<i64>,
    pub title: String,
    pub agent_id: Option<String>,
}
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Conversation {
    pub id: String,
    pub title: String,
    pub agent_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub version: i64,
}
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MessageInput {
    pub conversation_id: String,
    pub content: String,
}
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Message {
    pub id: String,
    pub conversation_id: String,
    pub role: String,
    pub content: String,
    pub token_input: Option<i64>,
    pub token_output: Option<i64>,
    pub created_at: String,
}
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TaskLog {
    pub id: String,
    pub task_id: String,
    pub log_level: String,
    pub content: String,
    pub created_at: String,
}
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TokenUsage {
    pub id: String,
    pub model_id: String,
    pub task_id: Option<String>,
    pub input_tokens: i64,
    pub output_tokens: i64,
    pub duration_ms: i64,
    pub success: bool,
    pub created_at: String,
}
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BackupInfo {
    pub id: String,
    pub created_at: String,
    pub bytes: u64,
    pub valid: bool,
    pub kind: String,
}
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseInfo {
    pub schema_version: i64,
    pub sqlite_version: String,
    pub path: String,
    pub integrity: String,
    pub auto_backup: bool,
    pub last_backup: Option<String>,
    pub warning: Option<String>,
}
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DataOverview {
    pub models: Vec<ModelConfig>,
    pub agents: Vec<Agent>,
    pub conversations: Vec<Conversation>,
    pub analytics: AnalyticsSummary,
    pub database: DatabaseInfo,
}
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct UsagePoint {
    pub date: String,
    pub input_tokens: i64,
    pub output_tokens: i64,
}
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ModelRank {
    pub id: String,
    pub name: String,
    pub calls: i64,
    pub tokens: i64,
}
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AnalyticsSummary {
    pub unreported_calls: i64,
    pub calls: i64,
    pub input_tokens: i64,
    pub output_tokens: i64,
    pub success_rate: Option<f64>,
    pub average_duration_ms: Option<f64>,
    pub trend: Vec<UsagePoint>,
    pub ranking: Vec<ModelRank>,
}
#[derive(Debug, Serialize, Deserialize)]
#[serde(
    tag = "action",
    content = "payload",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum DataRequest {
    Overview { days: u32 },
    SaveModel(ModelInput),
    DeleteModel { id: String, version: i64 },
    SaveAgent(AgentInput),
    DeleteAgent { id: String, version: i64 },
    SaveConversation(ConversationInput),
    DeleteConversation { id: String, version: i64 },
    ListMessages { conversation_id: String },
    AddMessage(MessageInput),
    UpdateMessage { id: String, content: String },
    DeleteMessage { id: String },
    ListTaskLogs { task_id: String },
    ListBackups,
    CreateBackup,
    RestoreBackup { id: String, confirmation: String },
    CheckIntegrity,
    SetAutoBackup { enabled: bool },
}
