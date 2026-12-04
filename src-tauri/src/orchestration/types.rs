use crate::database::Result;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

#[derive(Clone, Serialize, Deserialize, Debug)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct StepSpec {
    pub id: String,
    pub title: String,
    pub kind: String,
    pub agent_id: Option<String>,
    pub model_id: Option<String>,
    #[serde(default)]
    pub prompt: String,
    #[serde(default)]
    pub cwd: String,
    #[serde(default)]
    pub depends_on: Vec<String>,
    #[serde(default)]
    pub tool: String,
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PlanInput {
    pub id: Option<String>,
    pub version: Option<i64>,
    pub name: String,
    pub kind: String,
    pub nodes: Vec<StepSpec>,
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Plan {
    pub id: String,
    pub version: i64,
    pub name: String,
    pub kind: String,
    pub nodes: Vec<StepSpec>,
    pub updated_at: String,
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanRun {
    pub id: String,
    pub kind: String,
    pub plan_id: Option<String>,
    pub name: String,
    pub status: String,
    pub summary: String,
    pub created_at: String,
    pub finished_at: Option<String>,
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanStep {
    pub node_id: String,
    pub title: String,
    pub status: String,
    pub output: String,
    pub error: Option<String>,
    pub process_id: Option<String>,
}
#[derive(Deserialize)]
#[serde(
    tag = "action",
    content = "payload",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum PlanRequest {
    Overview,
    History {
        kind: String,
        cursor: Option<crate::database::history::HistoryCursor>,
    },
    Save(PlanInput),
    Delete {
        id: String,
        version: i64,
    },
    Start {
        id: String,
        version: i64,
    },
    Cancel,
    Steps {
        id: String,
    },
}
pub fn validate(input: &PlanInput) -> Result<Vec<usize>> {
    if input.name.trim().is_empty()
        || input.name.chars().count() > 120
        || !["collaboration", "workflow"].contains(&input.kind.as_str())
        || input.nodes.is_empty()
        || input.nodes.len() > 50
    {
        return Err("PLAN_INPUT".into());
    }
    let ids: HashSet<&str> = input.nodes.iter().map(|n| n.id.as_str()).collect();
    if ids.len() != input.nodes.len() {
        return Err("PLAN_DUPLICATE".into());
    }
    for node in &input.nodes {
        if node.id.is_empty()
            || node.id.len() > 128
            || node.title.trim().is_empty()
            || node.title.chars().count() > 120
            || node.prompt.chars().count() > 8000
            || node.cwd.len() > 2000
            || node.depends_on.len() > 50
            || !["agent", "model", "condition", "tool"].contains(&node.kind.as_str())
        {
            return Err("PLAN_INPUT".into());
        }
        if node
            .depends_on
            .iter()
            .any(|id| !ids.contains(id.as_str()) || id == &node.id)
        {
            return Err("PLAN_DEPENDENCY".into());
        }
        if node.kind == "agent" && node.agent_id.is_none()
            || node.kind == "model" && node.model_id.is_none()
        {
            return Err("PLAN_ASSIGNMENT".into());
        }
        if node.kind == "tool"
            && !["text", "memory.search", "memory.save"].contains(&node.tool.as_str())
        {
            return Err("PLAN_TOOL".into());
        }
    }
    let mut done = HashSet::new();
    let mut order = vec![];
    while order.len() < input.nodes.len() {
        let next =
            input.nodes.iter().enumerate().find(|(_, n)| {
                !done.contains(&n.id) && n.depends_on.iter().all(|d| done.contains(d))
            });
        let Some((i, node)) = next else {
            return Err("PLAN_CYCLE".into());
        };
        done.insert(node.id.clone());
        order.push(i);
    }
    Ok(order)
}
