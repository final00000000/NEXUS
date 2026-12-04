use serde::{Deserialize, Serialize};
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LinkInput {
    pub target_id: String,
    pub label: String,
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MemoryInput {
    pub id: Option<String>,
    pub version: Option<i64>,
    pub title: String,
    pub kind: String,
    pub content: String,
    pub tags: Vec<String>,
    pub links: Vec<LinkInput>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryLink {
    pub target_id: String,
    pub title: String,
    pub label: String,
    pub incoming: bool,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryRecord {
    pub id: String,
    pub version: i64,
    pub title: String,
    pub kind: String,
    pub content: String,
    pub tags: Vec<String>,
    pub source_ref: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub links: Vec<MemoryLink>,
}
#[derive(Deserialize)]
#[serde(
    tag = "action",
    content = "payload",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum MemoryRequest {
    Search {
        query: String,
        kind: Option<String>,
        offset: u32,
    },
    Save(MemoryInput),
    Delete {
        id: String,
        version: i64,
    },
    SaveResult {
        run_id: String,
        node_id: String,
        title: String,
    },
}
