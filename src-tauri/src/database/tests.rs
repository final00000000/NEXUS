use super::*;
use crate::model_runtime::{transport::Generated, CallInput, ModelOptions, ModelRequest};
use serde_json::json;

#[test]
fn upgrades_v3_v4_v5_without_losing_tasks_models_or_execution_history() {
    for version in 3..=5 {
        let root = tempfile::tempdir().unwrap();
        let mut conn = Connection::open(root.path().join("nexus.sqlite")).unwrap();
        migrations::create_at(&mut conn, version);
        let state = snapshot(9);
        workspace::write(&conn, &state).unwrap();
        let model_id = ModelRepository::save(&conn, &model("historical model")).unwrap();
        if version >= 4 {
            conn.execute("INSERT INTO task_runs(id,title,kind,cwd,status,created_at) VALUES('old-run','old execution','command','C:\\','running',?1)",[now()]).unwrap();
        }
        drop(conn);
        let mut database = Database::open(root.path()).unwrap();
        assert_eq!(database.info().unwrap().schema_version, migrations::VERSION);
        assert_eq!(
            database.load_workspace().unwrap().snapshot.unwrap()["tasks"],
            state["tasks"]
        );
        assert!(database
            .overview(7)
            .unwrap()
            .models
            .iter()
            .any(|m| m.id == model_id));
        if version >= 4 {
            assert_eq!(database.execution_runs().unwrap()[0].status, "interrupted")
        }
        assert_eq!(database.memory_search("", None, 0).unwrap()["total"], 0);
        assert!(database
            .schedule_request(crate::automation::types::ScheduleRequest::Overview)
            .is_ok());
        assert!(database
            .request(DataRequest::ListBackups)
            .unwrap()
            .as_array()
            .unwrap()
            .iter()
            .any(|b| b["kind"] == "pre-migration"));
    }
}

#[test]
fn v2_upgrade_model_calls_options_restore_and_interruption() {
    let root = tempfile::tempdir().unwrap();
    let mut conn = Connection::open(root.path().join("nexus.sqlite")).unwrap();
    migrations::create_v2(&mut conn);
    let mut state = snapshot(8);
    state["preferences"]["locale"] = json!("en-US");
    workspace::write(&conn, &state).unwrap();
    let mut config = model("Before upgrade");
    config.provider = "custom".into();
    let id = ModelRepository::save(&conn, &config).unwrap();
    drop(conn);
    let mut db = Database::open(root.path()).unwrap();
    assert_eq!(db.info().unwrap().schema_version, migrations::VERSION);
    assert_eq!(
        db.load_workspace().unwrap().snapshot.unwrap()["preferences"]["locale"],
        "en-US"
    );
    db.model_request(ModelRequest::Select {
        model_id: id.clone(),
    })
    .unwrap();
    db.model_request(ModelRequest::SaveOptions {
        model_id: id.clone(),
        version: 1,
        options: ModelOptions {
            max_output_tokens: 256,
            system_prompt: "test context".into(),
            supports_system: true,
        },
    })
    .unwrap();
    assert!(db
        .model_request(ModelRequest::SaveOptions {
            model_id: id.clone(),
            version: 1,
            options: ModelOptions::default()
        })
        .is_err());
    let input = CallInput {
        model_id: id.clone(),
        kind: "generate".into(),
        prompt: "private prompt not stored".into(),
    };
    let prepared = db.prepare_model_call(&input).unwrap();
    db.finish_model_call(
        &prepared.id,
        &Ok(Generated {
            text: "private output not stored".into(),
            input_tokens: Some(10),
            output_tokens: Some(4),
        }),
        400,
    )
    .unwrap();
    assert!(db
        .finish_model_call(&prepared.id, &Err("MODEL_NETWORK".into()), 10)
        .is_err());
    let missing = db.prepare_model_call(&input).unwrap();
    db.finish_model_call(
        &missing.id,
        &Ok(Generated {
            text: "no usage".into(),
            input_tokens: None,
            output_tokens: None,
        }),
        20,
    )
    .unwrap();
    assert_eq!(db.overview(7).unwrap().analytics.calls, 2);
    assert_eq!(db.overview(7).unwrap().analytics.unreported_calls, 1);
    let backup = db.request(DataRequest::CreateBackup).unwrap();
    let pending = db.prepare_model_call(&input).unwrap();
    drop(db);
    let mut db = Database::open(root.path()).unwrap();
    let overview = db.model_request(ModelRequest::Overview).unwrap();
    assert_eq!(overview["activeModelId"], id);
    assert_eq!(overview["models"][0]["options"]["maxOutputTokens"], 256);
    assert!(overview["calls"]
        .as_array()
        .unwrap()
        .iter()
        .any(|c| c["id"] == pending.id && c["status"] == "interrupted"));
    assert!(!overview.to_string().contains("private prompt"));
    db.request(DataRequest::RestoreBackup {
        id: backup["id"].as_str().unwrap().into(),
        confirmation: "RESTORE".into(),
    })
    .unwrap();
    assert_eq!(
        db.model_request(ModelRequest::Overview).unwrap()["calls"]
            .as_array()
            .unwrap()
            .len(),
        2
    );
    assert_eq!(db.overview(7).unwrap().analytics.input_tokens, 10);
}

#[cfg(windows)]
#[test]
fn credentials_bound_to_endpoint_and_absent_from_sqlite_backup() {
    use crate::model_runtime::credentials;
    struct Cleanup(Vec<String>);
    impl Drop for Cleanup {
        fn drop(&mut self) {
            for r in &self.0 {
                let _ = credentials::delete(r);
            }
        }
    }
    let mut cleanup = Cleanup(vec![]);
    let root = tempfile::tempdir().unwrap();
    let mut db = Database::open(root.path()).unwrap();
    db.save_workspace(snapshot(0)).unwrap();
    let id = create_model(&mut db);
    db.model_request(ModelRequest::SetCredential {
        model_id: id.clone(),
        version: 1,
        secret: "nexus-unique-test-secret-not-real".into(),
    })
    .unwrap();
    let configured = ModelRepository::list(&db.conn).unwrap().remove(0);
    cleanup.0.push(configured.credential_ref.clone().unwrap());
    assert!(
        db.model_request(ModelRequest::Overview).unwrap()["models"][0]["configured"]
            .as_bool()
            .unwrap()
    );
    let backup = db.request(DataRequest::CreateBackup).unwrap();
    let bytes = std::fs::read(
        root.path()
            .join("backups")
            .join(backup["id"].as_str().unwrap()),
    )
    .unwrap();
    let needle = b"nexus-unique-test-secret-not-real";
    assert!(!bytes.windows(needle.len()).any(|w| w == needle));
    let mut changed = model("New endpoint");
    changed.id = Some(id.clone());
    changed.version = Some(2);
    changed.base_url = "https://changed.example/v1".into();
    db.request(DataRequest::SaveModel(changed)).unwrap();
    assert!(ModelRepository::list(&db.conn).unwrap()[0]
        .credential_ref
        .is_none());
    assert!(db
        .prepare_model_call(&CallInput {
            model_id: id,
            kind: "test".into(),
            prompt: String::new()
        })
        .is_err());
}
fn snapshot(revision: i64) -> Value {
    json!({"schemaVersion":1,"revision":revision,"workspaceName":"SQLite workspace","preferences":{"theme":"dark","sidebarCollapsed":false,"reducedMotion":false},"tasks":[],"activities":[],"workflow":{"id":"default-workflow","name":"Flow","version":1,"createdAt":now(),"updatedAt":now(),"nodes":[],"edges":[]}})
}
fn model(name: &str) -> ModelInput {
    ModelInput {
        id: None,
        version: None,
        name: name.into(),
        provider: "openai".into(),
        base_url: "https://example.com/v1".into(),
        model_name: "test-model".into(),
        enabled: true,
    }
}
fn create_model(db: &mut Database) -> String {
    db.request(DataRequest::SaveModel(model("Test")))
        .unwrap()
        .as_str()
        .unwrap()
        .into()
}
#[test]
fn initialize_reopen_and_preserve_all_core_entities() {
    let root = tempfile::tempdir().unwrap();
    let mut db = Database::open(root.path()).unwrap();
    assert!(db.load_workspace().unwrap().snapshot.is_none());
    let mut workspace = snapshot(0);
    workspace["tasks"] = json!([{ "id":"task-1","title":"真实草稿","description":"context","target":"codex","status":"draft","createdAt":now(),"updatedAt":now(),"version":1 }]);
    db.save_workspace(workspace).unwrap();
    let model_id = create_model(&mut db);
    let agent_id = db
        .request(DataRequest::SaveAgent(AgentInput {
            id: None,
            version: None,
            name: "Coder".into(),
            description: "Local config".into(),
            agent_type: "codex".into(),
            model_id: Some(model_id.clone()),
            status: "offline".into(),
        }))
        .unwrap()
        .as_str()
        .unwrap()
        .to_owned();
    let conversation_id = db
        .request(DataRequest::SaveConversation(ConversationInput {
            id: None,
            version: None,
            title: "Notes".into(),
            agent_id: Some(agent_id),
        }))
        .unwrap()
        .as_str()
        .unwrap()
        .to_owned();
    db.request(DataRequest::AddMessage(MessageInput {
        conversation_id: conversation_id.clone(),
        content: "Persistent local note".into(),
    }))
    .unwrap();
    TaskLogRepository::append(
        &db.conn,
        &TaskLog {
            id: "log-1".into(),
            task_id: "task-1".into(),
            log_level: "info".into(),
            content: "Integration fixture; no process ran".into(),
            created_at: now(),
        },
    )
    .unwrap();
    TokenUsageRepository::append(
        &db.conn,
        &TokenUsage {
            id: "usage-1".into(),
            model_id,
            task_id: Some("task-1".into()),
            input_tokens: 100,
            output_tokens: 50,
            duration_ms: 1200,
            success: true,
            created_at: now(),
        },
    )
    .unwrap();
    drop(db);
    for _ in 0..2 {
        let db = Database::open(root.path()).unwrap();
        assert_eq!(
            db.load_workspace().unwrap().snapshot.unwrap()["tasks"][0]["title"],
            "真实草稿"
        );
        let overview = db.overview(7).unwrap();
        assert_eq!(overview.models.len(), 1);
        assert_eq!(overview.agents.len(), 1);
        assert_eq!(overview.conversations.len(), 1);
        assert_eq!(overview.analytics.calls, 1);
        assert_eq!(overview.analytics.input_tokens, 100);
        assert_eq!(overview.analytics.success_rate, Some(100.0));
        assert_eq!(
            MessageRepository::list(&db.conn, &conversation_id)
                .unwrap()
                .len(),
            1
        );
        assert_eq!(
            TaskLogRepository::list(&db.conn, "task-1").unwrap().len(),
            1
        );
        assert_eq!(overview.database.schema_version, migrations::VERSION);
    }
}
#[test]
fn upgrades_v1_preserving_rows_and_records_checksums() {
    let root = tempfile::tempdir().unwrap();
    let mut conn = Connection::open(root.path().join("nexus.sqlite")).unwrap();
    migrations::create_v1(&mut conn);
    workspace::write(&conn, &snapshot(4)).unwrap();
    ModelRepository::save(&conn, &model("Historical model")).unwrap();
    drop(conn);
    let db = Database::open(root.path()).unwrap();
    assert_eq!(db.info().unwrap().schema_version, migrations::VERSION);
    assert_eq!(
        db.load_workspace().unwrap().snapshot.unwrap()["revision"],
        4
    );
    assert_eq!(
        ModelRepository::list(&db.conn).unwrap()[0].name,
        "Historical model"
    );
    assert!(backups::list(root.path())
        .unwrap()
        .iter()
        .any(|b| b.kind == "pre-migration" && b.valid));
}
#[test]
fn crud_conflicts_foreign_keys_and_transaction_rollback() {
    let root = tempfile::tempdir().unwrap();
    let mut db = Database::open(root.path()).unwrap();
    db.save_workspace(snapshot(0)).unwrap();
    let id = create_model(&mut db);
    let mut update = model("Updated");
    update.id = Some(id.clone());
    update.version = Some(1);
    db.request(DataRequest::SaveModel(update.clone())).unwrap();
    assert!(db.request(DataRequest::SaveModel(update)).is_err());
    let agent = AgentInput {
        id: None,
        version: None,
        name: "A".into(),
        description: String::new(),
        agent_type: "gemini".into(),
        model_id: Some(id.clone()),
        status: "offline".into(),
    };
    let agent_id = db
        .request(DataRequest::SaveAgent(agent.clone()))
        .unwrap()
        .as_str()
        .unwrap()
        .to_owned();
    assert!(db
        .request(DataRequest::DeleteModel {
            id: id.clone(),
            version: 2
        })
        .is_err());
    let before = ModelRepository::list(&db.conn).unwrap().len();
    {
        let tx = db.conn.transaction().unwrap();
        ModelRepository::save(&tx, &model("Rolled back")).unwrap();
        let mut invalid = agent;
        invalid.model_id = Some("missing".into());
        assert!(AgentRepository::save(&tx, &invalid).is_err());
    }
    assert_eq!(ModelRepository::list(&db.conn).unwrap().len(), before);
    db.request(DataRequest::DeleteAgent {
        id: agent_id,
        version: 1,
    })
    .unwrap();
    db.request(DataRequest::DeleteModel { id, version: 2 })
        .unwrap();
    assert!(db.overview(7).unwrap().models.is_empty());
    let mut bad = snapshot(1);
    bad["tasks"] = json!([{ "id":"task","title":"T","description":"","target":"codex","status":"draft","createdAt":now(),"updatedAt":now(),"version":1,"agentId":"absent" }]);
    assert!(db.save_workspace(bad).is_err());
    assert_eq!(
        db.load_workspace().unwrap().snapshot.unwrap()["revision"],
        0
    );
}
#[test]
fn backups_restore_and_invalid_files_preserve_current_data() {
    let root = tempfile::tempdir().unwrap();
    let mut db = Database::open(root.path()).unwrap();
    db.save_workspace(snapshot(0)).unwrap();
    create_model(&mut db);
    let backup = backups::create(&db.conn, root.path(), "manual").unwrap();
    let second = backups::create(&db.conn, root.path(), "manual").unwrap();
    assert_ne!(backup.id, second.id);
    let mut next = snapshot(1);
    next["workspaceName"] = json!("Changed");
    db.save_workspace(next).unwrap();
    assert!(backups::restore(&mut db.conn, root.path(), &backup.id, "no").is_err());
    fs::write(root.path().join("backups/bad.sqlite"), b"not sqlite").unwrap();
    assert!(backups::restore(&mut db.conn, root.path(), "bad.sqlite", "RESTORE").is_err());
    assert!(backups::restore(&mut db.conn, root.path(), "../nexus.sqlite", "RESTORE").is_err());
    assert_eq!(
        db.load_workspace().unwrap().snapshot.unwrap()["workspaceName"],
        "Changed"
    );
    backups::restore(&mut db.conn, root.path(), &backup.id, "RESTORE").unwrap();
    assert_eq!(
        db.load_workspace().unwrap().snapshot.unwrap()["workspaceName"],
        "SQLite workspace"
    );
    assert_eq!(
        db.load_workspace().unwrap().snapshot.unwrap()["revision"],
        2
    );
    assert_eq!(db.overview(7).unwrap().models.len(), 1);
    assert!(backups::list(root.path())
        .unwrap()
        .iter()
        .any(|b| b.kind == "pre-restore"));
    assert!(backups::list(root.path())
        .unwrap()
        .iter()
        .any(|b| b.id == "bad.sqlite" && !b.valid));
}
#[test]
fn imports_legacy_once_and_preserves_source() {
    let root = tempfile::tempdir().unwrap();
    let original = serde_json::to_vec(&snapshot(8)).unwrap();
    fs::write(root.path().join("workspace-v1.json"), &original).unwrap();
    let mut db = Database::open(root.path()).unwrap();
    assert_eq!(
        db.load_workspace().unwrap().snapshot.unwrap()["revision"],
        8
    );
    assert!(db.warning.is_some());
    db.save_workspace(snapshot(9)).unwrap();
    drop(db);
    assert_eq!(
        Database::open(root.path())
            .unwrap()
            .load_workspace()
            .unwrap()
            .snapshot
            .unwrap()["revision"],
        9
    );
    assert_eq!(
        fs::read(root.path().join("workspace-v1.json")).unwrap(),
        original
    );
    assert!(root.path().join("workspace-v1.import-backup.json").exists());
}
#[test]
fn refuses_unknown_corrupt_future_and_concurrent_databases() {
    let root = tempfile::tempdir().unwrap();
    let db = Database::open(root.path()).unwrap();
    assert!(Database::open(root.path()).is_err());
    drop(db);
    let conn = Connection::open(root.path().join("nexus.sqlite")).unwrap();
    conn.pragma_update(None, "user_version", 99).unwrap();
    drop(conn);
    assert!(Database::open(root.path()).is_err());
    let corrupt = tempfile::tempdir().unwrap();
    fs::write(corrupt.path().join("nexus.sqlite"), b"broken").unwrap();
    assert!(Database::open(corrupt.path()).is_err());
    assert_eq!(
        fs::read(corrupt.path().join("nexus.sqlite")).unwrap(),
        b"broken"
    );
    let legacy = tempfile::tempdir().unwrap();
    fs::write(legacy.path().join("workspace-v1.json"), b"broken").unwrap();
    assert!(Database::open(legacy.path()).is_err());
}
#[test]
fn security_validation_and_empty_analytics() {
    let root = tempfile::tempdir().unwrap();
    let mut db = Database::open(root.path()).unwrap();
    let empty = db.overview(7).unwrap();
    assert_eq!(empty.analytics.calls, 0);
    assert_eq!(empty.analytics.success_rate, None);
    let mut input = model("Bad URL");
    input.base_url = "https://example.com/?api_key=secret".into();
    assert!(db.request(DataRequest::SaveModel(input)).is_err());
    assert!(serde_json::from_value::<ModelInput>(json!({"name":"x","provider":"openai","baseUrl":"https://example.com","modelName":"x","enabled":true,"apiKey":"secret"})).is_err());
    let hostile = "x'); DROP TABLE model_configs; --";
    db.request(DataRequest::SaveModel(model(hostile))).unwrap();
    assert_eq!(db.overview(7).unwrap().models[0].name, hostile);
    integrity(&db.conn).unwrap();
    assert!(db.overview(365).is_err());
}

#[test]
fn recovery_from_corrupt_or_missing_main_preserves_original_and_blocks_writers() {
    let root = tempfile::tempdir().unwrap();
    let mut db = Database::open(root.path()).unwrap();
    db.save_workspace(snapshot(0)).unwrap();
    let backup = backups::create(&db.conn, root.path(), "manual").unwrap();
    assert!(Database::recovery_request(
        root.path(),
        RecoveryRequest::Restore {
            id: backup.id.clone(),
            confirmation: "RESTORE".into()
        }
    )
    .is_err());
    drop(db);
    fs::write(root.path().join("nexus.sqlite"), b"corrupt-original").unwrap();
    assert!(Database::open(root.path()).is_err());
    Database::recovery_request(
        root.path(),
        RecoveryRequest::Restore {
            id: backup.id.clone(),
            confirmation: "RESTORE".into(),
        },
    )
    .unwrap();
    let original = fs::read_dir(root.path())
        .unwrap()
        .flatten()
        .find(|e| {
            e.file_name()
                .to_string_lossy()
                .starts_with("recovery-original-")
        })
        .unwrap();
    assert_eq!(
        fs::read(original.path().join("nexus.sqlite")).unwrap(),
        b"corrupt-original"
    );
    let db = Database::open(root.path()).unwrap();
    assert_eq!(
        db.load_workspace().unwrap().snapshot.unwrap()["workspaceName"],
        "SQLite workspace"
    );
    drop(db);
    fs::remove_file(root.path().join("nexus.sqlite")).unwrap();
    assert!(Database::open(root.path()).is_err());
    fs::write(root.path().join("recovery.pending"), "interrupted recovery").unwrap();
    assert!(Database::open(root.path()).is_err());
    Database::recovery_request(
        root.path(),
        RecoveryRequest::Restore {
            id: backup.id,
            confirmation: "RESTORE".into(),
        },
    )
    .unwrap();
    assert!(Database::open(root.path()).is_ok());
}

#[test]
fn restore_failure_rolls_back_and_keeps_protection_backup() {
    let root = tempfile::tempdir().unwrap();
    let mut db = Database::open(root.path()).unwrap();
    db.save_workspace(snapshot(0)).unwrap();
    let backup = backups::create(&db.conn, root.path(), "manual").unwrap();
    let mut next = snapshot(1);
    next["workspaceName"] = json!("Must survive failed restore");
    db.save_workspace(next.clone()).unwrap();
    assert!(
        backups::restore_checked(&mut db.conn, root.path(), &backup.id, "RESTORE", || Err(
            "TEST: failure after copy".into()
        ))
        .is_err()
    );
    assert_eq!(db.load_workspace().unwrap().snapshot.unwrap(), next);
    assert!(backups::list(root.path())
        .unwrap()
        .iter()
        .any(|b| b.kind == "pre-restore" && b.valid));
    integrity(&db.conn).unwrap();
}

#[test]
fn conversation_message_crud_and_invalid_relations_are_atomic() {
    let root = tempfile::tempdir().unwrap();
    let mut db = Database::open(root.path()).unwrap();
    let id = db
        .request(DataRequest::SaveConversation(ConversationInput {
            id: None,
            version: None,
            title: "First".into(),
            agent_id: None,
        }))
        .unwrap()
        .as_str()
        .unwrap()
        .to_owned();
    let message = db
        .request(DataRequest::AddMessage(MessageInput {
            conversation_id: id.clone(),
            content: "Original".into(),
        }))
        .unwrap()
        .as_str()
        .unwrap()
        .to_owned();
    db.request(DataRequest::UpdateMessage {
        id: message.clone(),
        content: "Updated".into(),
    })
    .unwrap();
    assert_eq!(
        MessageRepository::list(&db.conn, &id).unwrap()[0].content,
        "Updated"
    );
    db.request(DataRequest::SaveConversation(ConversationInput {
        id: Some(id.clone()),
        version: Some(3),
        title: "Renamed".into(),
        agent_id: None,
    }))
    .unwrap();
    assert!(db
        .request(DataRequest::AddMessage(MessageInput {
            conversation_id: "missing".into(),
            content: "Rejected".into()
        }))
        .is_err());
    db.request(DataRequest::DeleteMessage { id: message })
        .unwrap();
    assert!(MessageRepository::list(&db.conn, &id).unwrap().is_empty());
    db.request(DataRequest::AddMessage(MessageInput {
        conversation_id: id.clone(),
        content: "Cascade delete".into(),
    }))
    .unwrap();
    let version = ConversationRepository::list(&db.conn).unwrap()[0].version;
    db.request(DataRequest::DeleteConversation {
        id: id.clone(),
        version,
    })
    .unwrap();
    assert!(MessageRepository::list(&db.conn, &id).unwrap().is_empty());
    assert!(db.overview(7).unwrap().conversations.is_empty());
}

#[test]
fn detects_schema_tampering_and_incomplete_legacy_protection() {
    let root = tempfile::tempdir().unwrap();
    let db = Database::open(root.path()).unwrap();
    db.conn.execute_batch("DROP TABLE messages").unwrap();
    assert!(migrations::verify(&db.conn).is_err());
    drop(db);
    assert!(Database::open(root.path()).is_err());
    let legacy = tempfile::tempdir().unwrap();
    fs::write(
        legacy.path().join("workspace-v1.json"),
        serde_json::to_vec(&snapshot(0)).unwrap(),
    )
    .unwrap();
    fs::write(
        legacy.path().join("workspace-v1.import-backup.json"),
        b"partial",
    )
    .unwrap();
    assert!(Database::open(legacy.path()).is_err());
}

#[test]
fn ipc_contract_uses_camel_case_and_rejects_extra_fields() {
    let request: DataRequest =
        serde_json::from_value(json!({"action":"listMessages","payload":{"conversationId":"x"}}))
            .unwrap();
    assert!(matches!(request,DataRequest::ListMessages{conversation_id} if conversation_id == "x"));
    assert!(serde_json::from_value::<DataRequest>(json!({"action":"saveModel","payload":{"name":"x","provider":"openai","baseUrl":"https://example.com","modelName":"m","enabled":true,"apiKey":"never-accepted"}})).is_err());
}

#[test]
fn automatic_backup_setting_survives_reopen_and_is_once_per_utc_day() {
    let root = tempfile::tempdir().unwrap();
    let mut db = Database::open(root.path()).unwrap();
    db.save_workspace(snapshot(0)).unwrap();
    db.save_workspace(snapshot(1)).unwrap();
    let backups = backups::list(root.path()).unwrap();
    assert_eq!(
        backups
            .iter()
            .filter(|b| b.kind == "auto" && b.valid)
            .count(),
        1
    );
    db.request(DataRequest::SetAutoBackup { enabled: false })
        .unwrap();
    drop(db);
    let db = Database::open(root.path()).unwrap();
    assert!(!db.info().unwrap().auto_backup);
}

#[test]
fn backup_cache_skips_scans_detects_changes_and_never_authorizes_restore() {
    let root = tempfile::tempdir().unwrap();
    let mut db = Database::open(root.path()).unwrap();
    db.save_workspace(snapshot(0)).unwrap();
    let initial = backups::list(root.path()).unwrap().remove(0);
    let old = root.path().join("backups/auto_20000101T000000Z_old.sqlite");
    fs::write(&old, b"invalid historical backup").unwrap();
    backups::VALIDATIONS.with(|n| n.set(0));
    for revision in 1..4 {
        db.save_workspace(snapshot(revision)).unwrap();
        assert!(db.overview(7).unwrap().database.last_backup.is_some());
    }
    assert_eq!(backups::VALIDATIONS.with(|n| n.get()), 0);
    fs::write(
        root.path().join("backups").join(&initial.id),
        b"corrupted today",
    )
    .unwrap();
    db.save_workspace(snapshot(4)).unwrap();
    assert_eq!(backups::VALIDATIONS.with(|n| n.get()), 2); // changed candidate + replacement
    assert!(db
        .request(DataRequest::RestoreBackup {
            id: initial.id.clone(),
            confirmation: "RESTORE".into()
        })
        .is_err());
    assert_eq!(
        db.load_workspace().unwrap().snapshot.unwrap()["revision"],
        4
    );
    let items = db.request(DataRequest::ListBackups).unwrap();
    assert_eq!(
        items
            .as_array()
            .unwrap()
            .iter()
            .filter(|b| b["valid"] == false)
            .count(),
        2
    );
    let valid = items
        .as_array()
        .unwrap()
        .iter()
        .find(|b| b["valid"] == true)
        .unwrap()["id"]
        .as_str()
        .unwrap();
    fs::remove_file(root.path().join("backups").join(valid)).unwrap();
    db.save_workspace(snapshot(5)).unwrap();
    assert!(backups::list(root.path()).unwrap().iter().any(|b| b.valid));
    assert!(old.exists()); // no automatic cleanup
    db.warning = Some("legacy warning".into());
    fs::rename(
        root.path().join("backups"),
        root.path().join("saved-backups"),
    )
    .unwrap();
    fs::write(root.path().join("backups"), b"blocked").unwrap();
    db.save_workspace(snapshot(6)).unwrap();
    assert!(db.info().unwrap().warning.unwrap().contains("自动备份失败"));
    fs::remove_file(root.path().join("backups")).unwrap();
    fs::rename(
        root.path().join("saved-backups"),
        root.path().join("backups"),
    )
    .unwrap();
    db.save_workspace(snapshot(7)).unwrap();
    assert_eq!(
        db.info().unwrap().warning.as_deref(),
        Some("legacy warning")
    );
}

#[test]
fn backup_write_failure_and_readonly_migration_do_not_change_data() {
    let root = tempfile::tempdir().unwrap();
    let mut conn = Connection::open(root.path().join("v1.sqlite")).unwrap();
    migrations::create_v1(&mut conn);
    workspace::write(&conn, &snapshot(3)).unwrap();
    fs::write(root.path().join("backups"), b"blocked directory").unwrap();
    assert!(backups::create(&conn, root.path(), "manual").is_err());
    assert_eq!(workspace::load(&conn).unwrap().unwrap()["revision"], 3);
    drop(conn);
    let mut readonly = Connection::open_with_flags(
        root.path().join("v1.sqlite"),
        rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
    )
    .unwrap();
    assert!(migrations::migrate(&mut readonly).is_err());
    assert_eq!(migrations::verify(&readonly).unwrap(), 1);
    assert_eq!(workspace::load(&readonly).unwrap().unwrap()["revision"], 3);
}

#[test]
fn backup_timeout_rolls_back_destination() {
    let source = Connection::open_in_memory().unwrap();
    source
        .execute_batch("CREATE TABLE data(value TEXT); INSERT INTO data VALUES('source');")
        .unwrap();
    let mut target = Connection::open_in_memory().unwrap();
    target
        .execute_batch("CREATE TABLE data(value TEXT); INSERT INTO data VALUES('keep');")
        .unwrap();
    assert!(backups::copy_with_timeout(&source, &mut target, Duration::ZERO).is_err());
    assert_eq!(
        target
            .query_row("SELECT value FROM data", [], |r| r.get::<_, String>(0))
            .unwrap(),
        "keep"
    );
}

#[test]
fn task_updates_and_deletion_preserve_usage_and_cascade_logs() {
    let root = tempfile::tempdir().unwrap();
    let mut db = Database::open(root.path()).unwrap();
    let model_id = create_model(&mut db);
    let mut input = AgentInput {
        id: None,
        version: None,
        name: "Draft Agent".into(),
        description: String::new(),
        agent_type: "codex".into(),
        model_id: Some(model_id.clone()),
        status: "offline".into(),
    };
    let agent_id = db
        .request(DataRequest::SaveAgent(input.clone()))
        .unwrap()
        .as_str()
        .unwrap()
        .to_owned();
    input.id = Some(agent_id.clone());
    input.version = Some(1);
    input.status = "disabled".into();
    db.request(DataRequest::SaveAgent(input)).unwrap();
    assert_eq!(db.overview(7).unwrap().agents[0].status, "disabled");
    let mut workspace = snapshot(0);
    workspace["tasks"] = json!([{"id":"task-crud","title":"Before","description":"","target":"codex","status":"draft","priority":"normal","agentId":agent_id,"createdAt":now(),"updatedAt":now(),"version":1}]);
    db.save_workspace(workspace.clone()).unwrap();
    workspace["revision"] = json!(1);
    workspace["tasks"][0]["title"] = json!("After");
    workspace["tasks"][0]["priority"] = json!("high");
    workspace["tasks"][0]["status"] = json!("archived");
    workspace["tasks"][0]["version"] = json!(2);
    db.save_workspace(workspace.clone()).unwrap();
    assert_eq!(TaskRepository::list(&db.conn).unwrap()[0]["title"], "After");
    TaskLogRepository::append(
        &db.conn,
        &TaskLog {
            id: "log".into(),
            task_id: "task-crud".into(),
            log_level: "info".into(),
            content: "test fixture".into(),
            created_at: now(),
        },
    )
    .unwrap();
    TokenUsageRepository::append(
        &db.conn,
        &TokenUsage {
            id: "usage".into(),
            model_id,
            task_id: Some("task-crud".into()),
            input_tokens: 2,
            output_tokens: 3,
            duration_ms: 10,
            success: false,
            created_at: now(),
        },
    )
    .unwrap();
    workspace["revision"] = json!(2);
    workspace["tasks"] = json!([]);
    db.save_workspace(workspace).unwrap();
    assert!(TaskRepository::list(&db.conn).unwrap().is_empty());
    assert!(TaskLogRepository::list(&db.conn, "task-crud")
        .unwrap()
        .is_empty());
    assert_eq!(db.overview(7).unwrap().analytics.calls, 1);
    assert_eq!(
        db.conn
            .query_row(
                "SELECT task_id FROM token_usage WHERE id='usage'",
                [],
                |r| r.get::<_, Option<String>>(0)
            )
            .unwrap(),
        None
    );
}
