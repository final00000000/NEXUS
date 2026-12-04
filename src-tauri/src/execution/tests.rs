use super::*;

fn setup() -> (tempfile::TempDir, SharedDatabase, ProcessHub) {
    let root = tempfile::tempdir().unwrap();
    let db = Database::open(root.path()).unwrap();
    (root, Arc::new(Mutex::new(Some(db))), ProcessHub::default())
}
fn input(root: &std::path::Path, script: &str) -> StartInput {
    StartInput {
        title: "真实进程测试".into(),
        kind: "command".into(),
        cwd: root.to_string_lossy().into(),
        prompt: script.into(),
        task_id: None,
        agent_id: None,
        timeout_seconds: 20,
    }
}
fn wait(hub: &ProcessHub, db: &SharedDatabase, id: &str) -> RunRecord {
    let start = Instant::now();
    loop {
        let row = with_db(db, |d| d.execution_runs())
            .unwrap()
            .into_iter()
            .find(|r| r.id == id)
            .unwrap();
        if row.status != "running" {
            assert_eq!(hub.active().unwrap(), 0);
            return row;
        }
        assert!(
            start.elapsed() < Duration::from_secs(25),
            "process completion timed out"
        );
        thread::sleep(Duration::from_millis(50));
    }
}
#[test]
fn real_process_output_exit_reopen_and_failure() {
    let (root, db, hub) = setup();
    let id = hub
        .start(
            db.clone(),
            input(root.path(), "Write-Output 'NEXUS_REAL_PROCESS'; exit 0"),
            Arc::new(|_| {}),
        )
        .unwrap();
    assert_eq!(wait(&hub, &db, &id).status, "success");
    let text = with_db(&db, |d| d.execution_logs(&id, 0))
        .unwrap()
        .into_iter()
        .map(|l| l.content)
        .collect::<String>();
    assert!(text.contains("NEXUS_REAL_PROCESS"));
    let failed = hub
        .start(db.clone(), input(root.path(), "exit 7"), Arc::new(|_| {}))
        .unwrap();
    let row = wait(&hub, &db, &failed);
    assert_eq!(row.status, "failed");
    assert_eq!(row.exit_code, Some(7));
    let stats = with_db(&db, |d| d.execution_statistics(7)).unwrap();
    assert_eq!(stats["completed"], 2);
    assert_eq!(stats["succeeded"], 1);
    assert!(stats["averageDurationMs"].as_f64().unwrap() > 0.0);
    *db.lock().unwrap() = None;
    let reopened = Database::open(root.path()).unwrap();
    assert_eq!(reopened.execution_runs().unwrap().len(), 2);
    assert!(!reopened.execution_logs(&id, 0).unwrap().is_empty());
}

#[test]
fn pipe_credentials_split_between_reads_are_redacted() {
    let (root, db, hub) = setup();
    let id=hub.start(db.clone(),input(root.path(),"[Console]::Write('api_'); Start-Sleep -Milliseconds 150; [Console]::WriteLine('key=not-a-real-secret'); [Console]::Write('final output')"),Arc::new(|_|{})).unwrap();
    assert_eq!(wait(&hub, &db, &id).status, "success");
    let text = with_db(&db, |d| d.execution_logs(&id, 0))
        .unwrap()
        .into_iter()
        .map(|l| l.content)
        .collect::<String>();
    assert!(text.contains("[REDACTED]"));
    assert!(!text.contains("not-a-real-secret"));
    assert!(text.contains("final output"));
}
#[test]
fn cancellation_timeout_invalid_directory_and_interruption() {
    let (root, db, hub) = setup();
    let id = hub
        .start(
            db.clone(),
            input(root.path(), "Start-Sleep -Seconds 60"),
            Arc::new(|_| {}),
        )
        .unwrap();
    hub.cancel(&id).unwrap();
    assert_eq!(wait(&hub, &db, &id).status, "cancelled");
    let mut timed = input(root.path(), "Start-Sleep -Seconds 60");
    timed.timeout_seconds = 1;
    let id = hub.start(db.clone(), timed, Arc::new(|_| {})).unwrap();
    assert_eq!(wait(&hub, &db, &id).error.as_deref(), Some("EXEC_TIMEOUT"));
    let mut invalid = input(root.path(), "exit 0");
    invalid.cwd = "relative".into();
    assert!(hub.start(db.clone(), invalid, Arc::new(|_| {})).is_err());
    with_db(&db, |d| {
        d.execution_start("interrupted", &input(root.path(), "exit 0"))
    })
    .unwrap();
    *db.lock().unwrap() = None;
    let reopened = Database::open(root.path()).unwrap();
    assert!(reopened
        .execution_runs()
        .unwrap()
        .iter()
        .any(|r| r.id == "interrupted" && r.status == "interrupted"));
}
#[test]
fn utf8_split_and_redaction() {
    let data = "中文".as_bytes();
    let mut pending = data[..2].to_vec();
    assert_eq!(decode(&mut pending), "");
    pending.extend_from_slice(&data[2..]);
    assert_eq!(decode(&mut pending), "中文");
    assert!(!redact("Authorization: Bearer secret\n").contains("secret"));
}
#[test]
fn interactive_pty_input_resize_and_stop() {
    let (root, db, hub) = setup();
    let mut request = input(root.path(), "");
    request.kind = "shell".into();
    let id = hub.start(db.clone(), request, Arc::new(|_| {})).unwrap();
    let sink: EventSink = Arc::new(|_| {});
    hub.request(
        db.clone(),
        ExecutionRequest::Resize {
            id: id.clone(),
            cols: 120,
            rows: 30,
        },
        sink.clone(),
    )
    .unwrap();
    // A real terminal responds to ConPTY cursor-position queries before the shell starts.
    thread::sleep(Duration::from_millis(300));
    hub.request(
        db.clone(),
        ExecutionRequest::Write {
            id: id.clone(),
            text: "\x1b[1;1R".into(),
        },
        sink.clone(),
    )
    .unwrap();
    hub.request(
        db.clone(),
        ExecutionRequest::Write {
            id: id.clone(),
            text: "Write-Output ('PTY_' + 'OK')\r".into(),
        },
        sink,
    )
    .unwrap();
    let start = Instant::now();
    loop {
        let text = with_db(&db, |d| d.execution_logs(&id, 0))
            .unwrap()
            .into_iter()
            .map(|l| l.content)
            .collect::<String>();
        if text.contains("PTY_OK") {
            break;
        }
        assert!(
            start.elapsed() < Duration::from_secs(10),
            "PTY produced no output"
        );
        thread::sleep(Duration::from_millis(100));
    }
    hub.cancel(&id).unwrap();
    assert_eq!(wait(&hub, &db, &id).status, "cancelled");
}
