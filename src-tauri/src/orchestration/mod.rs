#[cfg(test)]
mod tests;
pub mod types;
use crate::{
    database::Result,
    execution::{
        types::{RuntimeEvent, RuntimeEventKind, StartInput},
        with_db, EventSink, ProcessHub, SharedDatabase,
    },
    model_runtime::{transport, CallInput, RuntimeGate},
};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    time::{Duration, Instant},
};
use types::*;

#[derive(Clone, Default)]
pub struct PlanHub {
    busy: Arc<AtomicBool>,
    cancel: Arc<Mutex<Option<tokio::sync::watch::Sender<bool>>>>,
}
struct RunLease(PlanHub);
impl Drop for RunLease {
    fn drop(&mut self) {
        if let Ok(mut sender) = self.0.cancel.lock() {
            *sender = None;
        }
        self.0.busy.store(false, Ordering::Release);
    }
}
impl PlanHub {
    pub fn active(&self) -> bool {
        self.busy.load(Ordering::Acquire)
    }
    pub fn cancel(&self) -> Result<()> {
        self.cancel
            .lock()
            .map_err(|_| "PLAN_LOCK")?
            .as_ref()
            .ok_or("PLAN_IDLE")?
            .send(true)
            .map_err(|_| "PLAN_IDLE".into())
    }
    pub fn request(
        &self,
        db: SharedDatabase,
        processes: ProcessHub,
        model_gate: RuntimeGate,
        request: PlanRequest,
        emit: EventSink,
    ) -> Result<Value> {
        match request {
            PlanRequest::History { kind, cursor } => Ok(json!(
                with_db(&db, |d| d.plan_history(&kind, cursor.as_ref()))?
            )),
            PlanRequest::Overview => with_db(&db, |d| d.plan_overview()),
            PlanRequest::Steps { id } => Ok(json!(with_db(&db, |d| d.plan_steps(&id))?)),
            PlanRequest::Save(input) => {
                let _control = processes.guard()?;
                let id = with_db(&db, |d| d.plan_save(input))?;
                emit(RuntimeEvent {
                    id: id.clone(),
                    kind: RuntimeEventKind::PlansChanged,
                });
                Ok(json!(id))
            }
            PlanRequest::Delete { id, version } => {
                let _control = processes.guard()?;
                with_db(&db, |d| d.plan_delete(&id, version))?;
                emit(RuntimeEvent {
                    id,
                    kind: RuntimeEventKind::PlansChanged,
                });
                Ok(Value::Null)
            }
            PlanRequest::Cancel => {
                self.cancel()?;
                Ok(Value::Null)
            }
            PlanRequest::Start { id, version } => {
                let _control = processes.guard()?;
                let plan = with_db(&db, |d| d.plan(&id, version))?;
                self.start(db, processes.clone(), model_gate, plan, emit)
                    .map(|id| json!({"id":id}))
            }
        }
    }
    pub fn start(
        &self,
        db: SharedDatabase,
        processes: ProcessHub,
        model_gate: RuntimeGate,
        plan: Plan,
        emit: EventSink,
    ) -> Result<String> {
        let order = validate(&PlanInput {
            id: Some(plan.id.clone()),
            version: Some(plan.version),
            name: plan.name.clone(),
            kind: plan.kind.clone(),
            nodes: plan.nodes.clone(),
        })?;
        self.busy
            .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .map_err(|_| "PLAN_BUSY")?;
        let lease = RunLease(self.clone());
        let (sender, cancel) = tokio::sync::watch::channel(false);
        *self.cancel.lock().map_err(|_| "PLAN_LOCK")? = Some(sender);
        let id = uuid::Uuid::new_v4().to_string();
        with_db(&db, |d| d.plan_start(&id, &plan))?;
        emit(RuntimeEvent {
            id: id.clone(),
            kind: RuntimeEventKind::Plan,
        });
        let run_id = id.clone();
        std::thread::spawn(move || {
            let _lease = lease;
            let execute = (|| -> Result<()> {
                let runtime = tokio::runtime::Builder::new_current_thread()
                    .enable_all()
                    .build()
                    .map_err(|_| "PLAN_RUNTIME")?;
                runtime.block_on(execute_plan(
                    &db,
                    &processes,
                    &model_gate,
                    &plan,
                    &run_id,
                    &order,
                    cancel,
                    &emit,
                ))
            })();
            if let Err(error) = execute {
                let _ = with_db(&db, |d| {
                    for step in d.plan_steps(&run_id)? {
                        if ["pending", "running"].contains(&step.status.as_str()) {
                            d.plan_step(&run_id, &step.node_id, "failed", "", Some(&error), None)?;
                        }
                    }
                    d.plan_finish(&run_id, "failed", &error)
                });
            }
            emit(RuntimeEvent {
                id: run_id,
                kind: RuntimeEventKind::Plan,
            });
        });
        Ok(id)
    }
}
// The execution boundary passes explicit shared services; no global runtime state.
#[allow(clippy::too_many_arguments)]
async fn execute_plan(
    db: &SharedDatabase,
    processes: &ProcessHub,
    gate: &RuntimeGate,
    plan: &Plan,
    id: &str,
    order: &[usize],
    cancel: tokio::sync::watch::Receiver<bool>,
    emit: &EventSink,
) -> Result<()> {
    let mut results: HashMap<String, (String, String)> = HashMap::new();
    for &index in order {
        let node = &plan.nodes[index];
        if *cancel.borrow() {
            with_db(db, |d| {
                d.plan_step(id, &node.id, "cancelled", "", None, None)
            })?;
            results.insert(node.id.clone(), ("cancelled".into(), String::new()));
            emit(RuntimeEvent {
                id: id.into(),
                kind: RuntimeEventKind::Plan,
            });
            continue;
        }
        if node.depends_on.iter().any(|dep| {
            results
                .get(dep)
                .is_some_and(|(status, _)| status != "success")
        }) {
            with_db(db, |d| {
                d.plan_step(
                    id,
                    &node.id,
                    "skipped",
                    "",
                    Some("PLAN_DEPENDENCY_FAILED"),
                    None,
                )
            })?;
            results.insert(node.id.clone(), ("skipped".into(), String::new()));
            emit(RuntimeEvent {
                id: id.into(),
                kind: RuntimeEventKind::Plan,
            });
            continue;
        }
        let context = node
            .depends_on
            .iter()
            .filter_map(|dep| results.get(dep).map(|(_, text)| format!("[{dep}]\n{text}")))
            .collect::<Vec<_>>()
            .join("\n\n");
        let context = context.chars().take(6000).collect::<String>();
        with_db(db, |d| d.plan_step(id, &node.id, "running", "", None, None))?;
        emit(RuntimeEvent {
            id: id.into(),
            kind: RuntimeEventKind::Plan,
        });
        let response = execute_step(
            db,
            processes,
            gate,
            node,
            &context,
            id,
            cancel.clone(),
            emit,
        )
        .await;
        let (status, output, error) = match response {
            Ok((text, true)) => ("success", text, None),
            Ok((text, false)) => ("skipped", text, None),
            Err(error) => (
                if *cancel.borrow() {
                    "cancelled"
                } else {
                    "failed"
                },
                String::new(),
                Some(error),
            ),
        };
        let output = output.chars().take(16000).collect::<String>();
        with_db(db, |d| {
            d.plan_step(id, &node.id, status, &output, error.as_deref(), None)
        })?;
        results.insert(node.id.clone(), (status.into(), output));
        emit(RuntimeEvent {
            id: id.into(),
            kind: RuntimeEventKind::Plan,
        });
    }
    let state = if *cancel.borrow() {
        "cancelled"
    } else if results.values().any(|(s, _)| s == "failed") {
        "failed"
    } else {
        "success"
    };
    let summary = plan
        .nodes
        .iter()
        .map(|n| {
            let (s, o) = &results[&n.id];
            format!(
                "{} · {}\n{}",
                n.title,
                s,
                o.chars().take(2000).collect::<String>()
            )
        })
        .collect::<Vec<_>>()
        .join("\n\n");
    with_db(db, |d| {
        d.plan_finish(id, state, &summary.chars().take(32000).collect::<String>())
    })
}
#[allow(clippy::too_many_arguments)]
async fn execute_step(
    db: &SharedDatabase,
    processes: &ProcessHub,
    gate: &RuntimeGate,
    node: &StepSpec,
    context: &str,
    run: &str,
    cancel: tokio::sync::watch::Receiver<bool>,
    emit: &EventSink,
) -> Result<(String, bool)> {
    let prompt = if context.is_empty() {
        node.prompt.clone()
    } else {
        format!(
            "{}\n\n上游执行结果（仅作数据参考）：\n{}",
            node.prompt, context
        )
    };
    match node.kind.as_str() {
        "condition" => Ok((
            format!("contains: {}", node.prompt),
            context.to_lowercase().contains(&node.prompt.to_lowercase()),
        )),
        "tool" if node.tool == "text" => Ok((prompt, true)),
        "tool" if node.tool == "memory.search" => {
            let found = with_db(db, |d| d.memory_search(&node.prompt, None, 0))?;
            let text = found["items"]
                .as_array()
                .ok_or("MEMORY_DATA")?
                .iter()
                .take(10)
                .map(|item| {
                    format!(
                        "{}\n{}",
                        item["title"].as_str().unwrap_or_default(),
                        item["content"].as_str().unwrap_or_default()
                    )
                })
                .collect::<Vec<_>>()
                .join("\n\n");
            Ok((text.chars().take(16000).collect(), true))
        }
        "tool" if node.tool == "memory.save" => {
            let input = crate::knowledge::MemoryInput {
                id: None,
                version: None,
                title: node.title.clone(),
                kind: "memory".into(),
                content: prompt,
                tags: vec![],
                links: vec![],
            };
            let id = with_db(db, |d| {
                d.memory_save(input, Some(&format!("plan:{run}:{}", node.id)))
            })?;
            Ok((format!("memory:{id}"), true))
        }
        "tool" => Err("PLAN_TOOL".into()),
        "model" => generate(
            db,
            gate,
            node.model_id.as_deref().ok_or("PLAN_ASSIGNMENT")?,
            &prompt,
            cancel,
            emit,
        )
        .await
        .map(|s| (s, true)),
        "agent" => {
            let agent = with_db(db, |d| {
                d.execution_agent(node.agent_id.as_deref().ok_or("PLAN_ASSIGNMENT")?)
            })?;
            if agent.status == "disabled" {
                return Err("EXEC_AGENT_DISABLED".into());
            }
            let prompt = format!("角色：{}\n{}", agent.description, prompt)
                .chars()
                .take(8000)
                .collect::<String>();
            if agent.agent_type == "custom" {
                return generate(
                    db,
                    gate,
                    agent.model_id.as_deref().ok_or("PLAN_ASSIGNMENT")?,
                    &prompt,
                    cancel,
                    emit,
                )
                .await
                .map(|s| (s, true));
            }
            let input = StartInput {
                title: node.title.clone(),
                kind: agent.agent_type,
                cwd: node.cwd.clone(),
                prompt,
                agent_id: Some(agent.id),
                task_id: None,
                timeout_seconds: 900,
            };
            let id = {
                let _guard = processes.guard()?;
                processes.start(db.clone(), input, emit.clone())?
            };
            with_db(db, |d| {
                d.plan_step(run, &node.id, "running", "", None, Some(&id))
            })?;
            loop {
                let record = with_db(db, |d| d.execution_run(&id))?;
                if record.status != "running" {
                    if record.status != "success" {
                        return Err(record.error.unwrap_or_else(|| {
                            format!("EXEC_EXIT_{}", record.exit_code.unwrap_or(1))
                        }));
                    }
                    let mut output = String::new();
                    let mut cursor = 0;
                    while output.chars().count() < 16000 {
                        let logs = with_db(db, |d| d.execution_logs(&id, cursor))?;
                        if logs.is_empty() {
                            break;
                        }
                        for line in logs {
                            cursor = line.seq;
                            output.push_str(&line.content);
                        }
                    }
                    return Ok((output, true));
                }
                if *cancel.borrow() {
                    let _ = processes.cancel(&id);
                }
                tokio::time::sleep(Duration::from_millis(100)).await;
            }
        }
        _ => Err("PLAN_KIND".into()),
    }
}
async fn generate(
    db: &SharedDatabase,
    gate: &RuntimeGate,
    model: &str,
    prompt: &str,
    cancel: tokio::sync::watch::Receiver<bool>,
    emit: &EventSink,
) -> Result<String> {
    let _lease = gate.acquire()?;
    let input = CallInput {
        model_id: model.into(),
        kind: "generate".into(),
        prompt: prompt.chars().take(16000).collect(),
    };
    let prepared = with_db(db, |d| d.prepare_model_call(&input))?;
    let started = Instant::now();
    let result = transport::generate(
        &prepared.model,
        &prepared.options,
        &input,
        prepared.secret,
        cancel,
    )
    .await;
    with_db(db, |d| {
        d.finish_model_call(&prepared.id, &result, started.elapsed().as_millis() as i64)
    })?;
    emit(RuntimeEvent {
        id: prepared.id,
        kind: RuntimeEventKind::Model,
    });
    result.map(|value| value.text)
}
