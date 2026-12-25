use super::*;
use crate::{
    automation::types::*,
    database::{models::DataRequest, Database},
    knowledge::*,
    orchestration::types::*,
};
use serde_json::{json, Value};
fn memory(title: &str, kind: &str) -> MemoryInput {
    MemoryInput {
        id: None,
        version: None,
        title: title.into(),
        kind: kind.into(),
        content: "长期中文知识 100%".into(),
        tags: vec!["中文".into()],
        links: vec![],
    }
}
fn plan(database: &mut Database) -> String {
    database
        .plan_save(PlanInput {
            id: None,
            version: None,
            name: "自动归档".into(),
            kind: "workflow".into(),
            nodes: vec![
                StepSpec {
                    id: "save".into(),
                    title: "工作流记忆".into(),
                    kind: "tool".into(),
                    tool: "memory.save".into(),
                    agent_id: None,
                    model_id: None,
                    cwd: String::new(),
                    prompt: "自动化真实结果".into(),
                    depends_on: vec![],
                },
                StepSpec {
                    id: "search".into(),
                    title: "检索".into(),
                    kind: "tool".into(),
                    tool: "memory.search".into(),
                    agent_id: None,
                    model_id: None,
                    cwd: String::new(),
                    prompt: "自动化真实".into(),
                    depends_on: vec!["save".into()],
                },
            ],
        })
        .unwrap()
}
fn save_schedule(database: &mut Database, plan_id: &str, policy: &str) -> String {
    database
        .schedule_request(ScheduleRequest::Save(ScheduleInput {
            id: None,
            version: None,
            name: policy.into(),
            plan_id: plan_id.into(),
            enabled: true,
            interval_seconds: 60,
            missed_policy: policy.into(),
        }))
        .unwrap()
        .as_str()
        .unwrap()
        .into()
}
fn overview(db: &SharedDatabase) -> Value {
    with_db(db, |d| d.schedule_request(ScheduleRequest::Overview)).unwrap()
}
#[test]
fn memory_crud_links_search_rollback_restart_and_backup() {
    let root = tempfile::tempdir().unwrap();
    let mut db = Database::open(root.path()).unwrap();
    let person = db.memory_save(memory("张三", "person"), None).unwrap();
    let mut event = memory("发布事件", "event");
    event.links = vec![LinkInput {
        target_id: person.clone(),
        label: "参与".into(),
    }];
    let id = db.memory_save(event, None).unwrap();
    let result = db.memory_search("发布", Some("event"), 0).unwrap();
    assert_eq!(result["total"], 1);
    assert_eq!(result["items"][0]["links"][0]["title"], "张三");
    assert_eq!(db.memory_search("%", None, 0).unwrap()["total"], 2);
    assert_eq!(
        db.memory_search("' OR 1=1 --", None, 0).unwrap()["total"],
        0
    );
    let mut edit = memory("changed", "event");
    edit.id = Some(id.clone());
    edit.version = Some(1);
    edit.links = vec![LinkInput {
        target_id: "missing".into(),
        label: "关联".into(),
    }];
    assert!(db.memory_save(edit.clone(), None).is_err());
    assert_eq!(
        db.memory_search("发布", None, 0).unwrap()["items"][0]["version"],
        1
    );
    edit.links.clear();
    edit.title = "已编辑".into();
    db.memory_save(edit.clone(), None).unwrap();
    assert!(db.memory_save(edit, None).is_err());
    let backup = db.request(DataRequest::CreateBackup).unwrap();
    drop(db);
    let mut db = Database::open(root.path()).unwrap();
    assert_eq!(db.memory_search("已编辑", None, 0).unwrap()["total"], 1);
    db.memory_request(MemoryRequest::Delete {
        id: id.clone(),
        version: 2,
    })
    .unwrap();
    assert_eq!(db.memory_search("已编辑", None, 0).unwrap()["total"], 0);
    db.request(DataRequest::RestoreBackup {
        id: backup["id"].as_str().unwrap().into(),
        confirmation: "RESTORE".into(),
    })
    .unwrap();
    assert_eq!(db.memory_search("已编辑", None, 0).unwrap()["total"], 1);
    db.request(DataRequest::CheckIntegrity).unwrap();
}
#[test]
fn scheduler_claim_once_executes_tools_and_restore_pauses() {
    let root = tempfile::tempdir().unwrap();
    let mut database = Database::open(root.path()).unwrap();
    let id = plan(&mut database);
    save_schedule(&mut database, &id, "once");
    let db = Arc::new(Mutex::new(Some(database)));
    let process = ProcessHub::default();
    let plans = PlanHub::default();
    let gate = RuntimeGate::default();
    let emit: EventSink = Arc::new(|_| {});
    let at = chrono::Utc::now() + chrono::Duration::seconds(61);
    Scheduler::tick(&db, &process, &plans, &gate, &emit, at).unwrap();
    let start = std::time::Instant::now();
    while plans.active() {
        assert!(start.elapsed() < std::time::Duration::from_secs(10));
        std::thread::sleep(std::time::Duration::from_millis(10));
    }
    Scheduler::tick(&db, &process, &plans, &gate, &emit, at).unwrap();
    let data = overview(&db);
    assert_eq!(data["runs"].as_array().unwrap().len(), 1);
    assert_eq!(data["runs"][0]["status"], "success");
    let run = data["runs"][0]["planRunId"].as_str().unwrap();
    let steps = with_db(&db, |d| d.plan_steps(run)).unwrap();
    assert!(steps[1].output.contains("自动化真实结果"));
    let backup = with_db(&db, |d| d.request(DataRequest::CreateBackup)).unwrap();
    *db.lock().unwrap() = None;
    *db.lock().unwrap() = Some(Database::open(root.path()).unwrap());
    assert_eq!(overview(&db)["schedules"][0]["enabled"], true);
    with_db(&db, |d| {
        d.request(DataRequest::RestoreBackup {
            id: backup["id"].as_str().unwrap().into(),
            confirmation: "RESTORE".into(),
        })
    })
    .unwrap();
    assert_eq!(overview(&db)["schedules"][0]["enabled"], false);
}
#[test]
fn missed_occurrence_skip_stale_plan_and_claim_recovery() {
    let root = tempfile::tempdir().unwrap();
    let mut db = Database::open(root.path()).unwrap();
    let id = plan(&mut db);
    save_schedule(&mut db, &id, "skip");
    assert!(db
        .schedule_claim(chrono::Utc::now() + chrono::Duration::seconds(181))
        .unwrap()
        .is_none());
    assert_eq!(
        db.schedule_request(ScheduleRequest::Overview).unwrap()["runs"][0]["status"],
        "skipped"
    );
    save_schedule(&mut db, &id, "once");
    let claim = db
        .schedule_claim(chrono::Utc::now() + chrono::Duration::seconds(61))
        .unwrap()
        .unwrap();
    drop(db);
    let mut db = Database::open(root.path()).unwrap();
    let data = db.schedule_request(ScheduleRequest::Overview).unwrap();
    let claimed = data["runs"]
        .as_array()
        .unwrap()
        .iter()
        .find(|r| r["id"] == json!(claim.0))
        .unwrap();
    assert_eq!(claimed["status"], "interrupted");
    let saved = db.plan(&id, 1).unwrap();
    db.plan_save(PlanInput {
        id: Some(id.clone()),
        version: Some(1),
        name: saved.name,
        kind: saved.kind,
        nodes: saved.nodes,
    })
    .unwrap();
    assert!(
        db.schedule_request(ScheduleRequest::Overview).unwrap()["schedules"]
            .as_array()
            .unwrap()
            .iter()
            .all(|s| s["enabled"] == false)
    );
    assert!(db.plan_delete(&id, 2).is_err()); // an existing schedule protects its referenced plan
}

#[test]
fn scheduler_emits_for_skipped_occurrence_but_not_idle_ticks() {
    let root = tempfile::tempdir().unwrap();
    let mut database = Database::open(root.path()).unwrap();
    let id = plan(&mut database);
    save_schedule(&mut database, &id, "skip");
    let db = Arc::new(Mutex::new(Some(database)));
    let process = ProcessHub::default();
    let plans = PlanHub::default();
    let gate = RuntimeGate::default();
    let events = Arc::new(Mutex::new(Vec::new()));
    let collected = events.clone();
    let readable = db.clone();
    let emit: EventSink = Arc::new(move |event| {
        let snapshot = overview(&readable);
        collected.lock().unwrap().push((event.kind, snapshot));
    });
    let at = chrono::Utc::now();
    Scheduler::tick(&db, &process, &plans, &gate, &emit, at).unwrap();
    assert!(events.lock().unwrap().is_empty());
    let due = at + chrono::Duration::seconds(181);
    Scheduler::tick(&db, &process, &plans, &gate, &emit, due).unwrap();
    Scheduler::tick(&db, &process, &plans, &gate, &emit, due).unwrap();
    let events = events.lock().unwrap();
    assert_eq!(events.len(), 1);
    assert_eq!(events[0].0, RuntimeEventKind::Schedule);
    assert_eq!(events[0].1["runs"][0]["status"], "skipped");
}
#[test]
fn schedule_dispatch_rejects_missing_or_already_interrupted_claims() {
    let root = tempfile::tempdir().unwrap();
    let mut db = Database::open(root.path()).unwrap();
    let id = plan(&mut db);
    save_schedule(&mut db, &id, "once");
    let (claim_id, _) = db
        .schedule_claim(chrono::Utc::now() + chrono::Duration::seconds(61))
        .unwrap()
        .unwrap();
    drop(db);

    let mut db = Database::open(root.path()).unwrap();
    assert!(db
        .schedule_dispatched(&claim_id, &Ok("run-id".into()))
        .is_err());
    assert!(db
        .schedule_dispatched("missing-claim", &Err("dispatch failed".into()))
        .is_err());
    let runs = db.schedule_request(ScheduleRequest::Overview).unwrap();
    assert_eq!(runs["runs"].as_array().unwrap().len(), 1);
    assert_eq!(runs["runs"][0]["status"], "interrupted");
    assert!(runs["runs"][0]["planRunId"].is_null());
}

#[test]
fn scheduled_plan_failure_includes_step_error_in_schedule_history() {
    let root = tempfile::tempdir().unwrap();
    let mut database = Database::open(root.path()).unwrap();
    let plan_id = database
        .plan_save(PlanInput {
            id: None,
            version: None,
            name: "失败原因回归".into(),
            kind: "workflow".into(),
            nodes: vec![StepSpec {
                id: "missing-model".into(),
                title: "不存在的模型".into(),
                kind: "model".into(),
                tool: String::new(),
                agent_id: None,
                model_id: Some("missing-model".into()),
                cwd: String::new(),
                prompt: "不会发送网络请求".into(),
                depends_on: vec![],
            }],
        })
        .unwrap();
    let schedule_id = save_schedule(&mut database, &plan_id, "once");
    let db = Arc::new(Mutex::new(Some(database)));
    let process = ProcessHub::default();
    let plans = PlanHub::default();
    let gate = RuntimeGate::default();
    let emit: EventSink = Arc::new(|_| {});

    Scheduler::tick(
        &db,
        &process,
        &plans,
        &gate,
        &emit,
        chrono::Utc::now() + chrono::Duration::seconds(61),
    )
    .unwrap();
    let start = std::time::Instant::now();
    while plans.active() {
        assert!(start.elapsed() < std::time::Duration::from_secs(10));
        std::thread::sleep(std::time::Duration::from_millis(10));
    }

    let data = with_db(&db, |database| {
        database.schedule_request(ScheduleRequest::History { cursor: None })
    })
    .unwrap();
    let run = data["items"]
        .as_array()
        .unwrap()
        .iter()
        .find(|run| run["scheduleId"] == schedule_id)
        .unwrap();
    assert_eq!(run["status"], "failed");
    assert_eq!(run["error"], "MODEL_NOT_FOUND");
}
