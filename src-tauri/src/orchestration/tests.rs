use super::*;
fn step(id: &str, deps: Vec<String>) -> StepSpec {
    StepSpec {
        id: id.into(),
        title: id.into(),
        kind: "tool".into(),
        agent_id: None,
        model_id: None,
        prompt: format!("output-{id}"),
        cwd: String::new(),
        depends_on: deps,
        tool: "text".into(),
    }
}
#[test]
fn rejects_cycles_missing_dependencies_and_duplicate_ids() {
    let mut input = PlanInput {
        id: None,
        version: None,
        name: "plan".into(),
        kind: "collaboration".into(),
        nodes: vec![step("a", vec![]), step("b", vec!["a".into()])],
    };
    assert_eq!(validate(&input).unwrap(), vec![0, 1]);
    input.nodes[0].depends_on = vec!["b".into()];
    assert_eq!(validate(&input).unwrap_err(), "PLAN_CYCLE");
    input.nodes[0].depends_on = vec!["missing".into()];
    assert!(validate(&input).is_err());
    input.nodes[0] = step("b", vec![]);
    assert!(validate(&input).is_err());
}
#[test]
fn executes_dependencies_conditions_and_persists_summary() {
    let root = tempfile::tempdir().unwrap();
    let mut database = crate::database::Database::open(root.path()).unwrap();
    let mut condition = step("check", vec!["a".into()]);
    condition.kind = "condition".into();
    condition.prompt = "absent".into();
    let input = PlanInput {
        id: None,
        version: None,
        name: "real DAG".into(),
        kind: "collaboration".into(),
        nodes: vec![
            step("a", vec![]),
            step("b", vec!["a".into()]),
            condition,
            step("skipped", vec!["check".into()]),
        ],
    };
    let id = database.plan_save(input).unwrap();
    let plan = database.plan(&id, 1).unwrap();
    let db = Arc::new(Mutex::new(Some(database)));
    let hub = PlanHub::default();
    let events = Arc::new(Mutex::new(Vec::new()));
    let observed = events.clone();
    let observed_db = db.clone();
    let run = hub
        .start(
            db.clone(),
            ProcessHub::default(),
            RuntimeGate::default(),
            plan,
            Arc::new(move |event| {
                // Notification consumers can immediately read committed state.
                let data = with_db(&observed_db, |d| d.plan_overview()).unwrap();
                observed.lock().unwrap().push((event, data));
            }),
        )
        .unwrap();
    let start = Instant::now();
    while hub.active() {
        assert!(start.elapsed() < Duration::from_secs(10));
        std::thread::sleep(Duration::from_millis(20));
    }
    let steps = with_db(&db, |d| d.plan_steps(&run)).unwrap();
    let events = events.lock().unwrap();
    assert!(events
        .iter()
        .all(|(e, _)| e.kind == RuntimeEventKind::Plan && e.id == run));
    assert!(events.len() >= 8);
    assert_eq!(events.first().unwrap().1["runs"][0]["status"], "running");
    assert_eq!(events.last().unwrap().1["runs"][0]["status"], "success");
    assert_eq!(steps[1].status, "success");
    assert!(steps[1].output.contains("output-a"));
    assert_eq!(steps[3].status, "skipped");
    *db.lock().unwrap() = None;
    let reopened = crate::database::Database::open(root.path()).unwrap();
    let overview = reopened.plan_overview().unwrap();
    assert_eq!(overview["runs"][0]["status"], "success");
    assert!(overview["runs"][0]["summary"]
        .as_str()
        .unwrap()
        .contains("output-b"));
}

fn wait(hub: &PlanHub) {
    let start = Instant::now();
    while hub.active() {
        assert!(start.elapsed() < Duration::from_secs(10));
        std::thread::sleep(Duration::from_millis(10));
    }
}

#[test]
fn model_agent_chain_failure_cancel_and_backup() {
    use crate::database::{models::*, Database};
    use std::io::{Read, Write};
    use std::net::TcpListener;
    let root = tempfile::tempdir().unwrap();
    let mut database = Database::open(root.path()).unwrap();
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/v1", listener.local_addr().unwrap());
    let model = database
        .request(DataRequest::SaveModel(ModelInput {
            id: None,
            version: None,
            name: "local test".into(),
            provider: "custom".into(),
            base_url: url,
            model_name: "test".into(),
            enabled: true,
        }))
        .unwrap()
        .as_str()
        .unwrap()
        .to_owned();
    let agent = database
        .request(DataRequest::SaveAgent(AgentInput {
            id: None,
            version: None,
            name: "reviewer".into(),
            description: "review".into(),
            agent_type: "custom".into(),
            model_id: Some(model.clone()),
            status: "offline".into(),
        }))
        .unwrap()
        .as_str()
        .unwrap()
        .to_owned();
    let worker = std::thread::spawn(move || {
        let mut requests = vec![];
        for index in 0..2 {
            let (mut socket, _) = listener.accept().unwrap();
            socket
                .set_read_timeout(Some(Duration::from_secs(5)))
                .unwrap();
            let mut bytes = vec![];
            loop {
                let mut buffer = [0; 4096];
                let n = socket.read(&mut buffer).unwrap();
                assert!(n > 0);
                bytes.extend_from_slice(&buffer[..n]);
                let text = String::from_utf8_lossy(&bytes);
                if let Some(end) = text.find("\r\n\r\n") {
                    let length = text[..end]
                        .lines()
                        .find_map(|l| {
                            l.to_lowercase()
                                .strip_prefix("content-length:")
                                .and_then(|v| v.trim().parse::<usize>().ok())
                        })
                        .unwrap_or(0);
                    if bytes.len() >= end + 4 + length {
                        break;
                    }
                }
            }
            requests.push(String::from_utf8(bytes).unwrap());
            let body=json!({"choices":[{"message":{"content":format!("result-{index}")}}],"usage":{"prompt_tokens":2,"completion_tokens":3}}).to_string();
            write!(
                socket,
                "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            )
            .unwrap();
        }
        requests
    });
    let mut first = step("first", vec![]);
    first.kind = "model".into();
    first.model_id = Some(model.clone());
    let mut second = step("second", vec!["first".into()]);
    second.kind = "agent".into();
    second.agent_id = Some(agent);
    let id = database
        .plan_save(PlanInput {
            id: None,
            version: None,
            name: "chain".into(),
            kind: "collaboration".into(),
            nodes: vec![first, second],
        })
        .unwrap();
    let plan = database.plan(&id, 1).unwrap();
    let db = Arc::new(Mutex::new(Some(database)));
    let hub = PlanHub::default();
    let run = hub
        .start(
            db.clone(),
            ProcessHub::default(),
            RuntimeGate::default(),
            plan.clone(),
            Arc::new(|_| {}),
        )
        .unwrap();
    wait(&hub);
    assert!(worker.join().unwrap()[1].contains("result-0"));
    assert_eq!(
        with_db(&db, |d| d.plan_steps(&run)).unwrap()[1].output,
        "result-1"
    );
    let backup = with_db(&db, |d| d.request(DataRequest::CreateBackup)).unwrap();
    // A failed first node blocks its dependent instead of inventing a result.
    let mut broken = plan.clone();
    broken.nodes[0].model_id = Some("missing".into());
    let failed = hub
        .start(
            db.clone(),
            ProcessHub::default(),
            RuntimeGate::default(),
            broken,
            Arc::new(|_| {}),
        )
        .unwrap();
    wait(&hub);
    let steps = with_db(&db, |d| d.plan_steps(&failed)).unwrap();
    assert_eq!(steps[0].status, "failed");
    assert_eq!(steps[1].status, "skipped");
    // An accepted request that never returns can be cancelled promptly.
    let stalled = TcpListener::bind("127.0.0.1:0").unwrap();
    with_db(&db, |d| {
        d.request(DataRequest::SaveModel(ModelInput {
            id: Some(model),
            version: Some(1),
            name: "stall".into(),
            provider: "custom".into(),
            base_url: format!("http://{}", stalled.local_addr().unwrap()),
            model_name: "test".into(),
            enabled: true,
        }))
    })
    .unwrap();
    let cancelled = hub
        .start(
            db.clone(),
            ProcessHub::default(),
            RuntimeGate::default(),
            plan,
            Arc::new(|_| {}),
        )
        .unwrap();
    hub.cancel().unwrap();
    wait(&hub);
    assert_eq!(
        with_db(&db, |d| d.plan_steps(&cancelled)).unwrap()[1].status,
        "cancelled"
    );
    with_db(&db, |d| {
        d.request(DataRequest::RestoreBackup {
            id: backup["id"].as_str().unwrap().into(),
            confirmation: "RESTORE".into(),
        })
    })
    .unwrap();
    with_db(&db, |d| d.plan_delete(&id, 1)).unwrap();
    let overview = with_db(&db, |d| d.plan_overview()).unwrap();
    assert!(overview["runs"][0]["planId"].is_null());
    assert_eq!(overview["runs"][0]["kind"], "collaboration");
    assert_eq!(overview["runs"][0]["status"], "success");
}
