use super::*;
use crate::database::models::ModelConfig;
use serde_json::json;
use std::{
    io::{Read, Write},
    net::TcpListener,
    time::Duration,
};

fn model(url: String, provider: &str) -> ModelConfig {
    ModelConfig {
        id: "test".into(),
        name: "Test".into(),
        provider: provider.into(),
        base_url: url,
        model_name: "test-model".into(),
        enabled: true,
        credential_ref: None,
        created_at: String::new(),
        updated_at: String::new(),
        version: 1,
    }
}
fn server(status: &str, body: String) -> (String, std::thread::JoinHandle<String>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/v1", listener.local_addr().unwrap());
    let status = status.to_owned();
    let worker = std::thread::spawn(move || {
        let (mut socket, _) = listener.accept().unwrap();
        socket
            .set_read_timeout(Some(Duration::from_secs(5)))
            .unwrap();
        let mut bytes = Vec::new();
        let mut buffer = [0; 4096];
        loop {
            let n = socket.read(&mut buffer).unwrap();
            if n == 0 {
                break;
            }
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
        write!(socket,"HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",body.len()).unwrap();
        String::from_utf8(bytes).unwrap()
    });
    (url, worker)
}
#[test]
fn endpoint_validation() {
    for u in [
        "http://example.com/v1",
        "https://user:secret@example.com",
        "https://example.com?key=secret",
        "https://example.com#fragment",
    ] {
        assert!(transport::endpoint(&model(u.into(), "custom")).is_err());
    }
    assert_eq!(
        transport::endpoint(&model("http://127.0.0.1:8888/v1/".into(), "custom"))
            .unwrap()
            .path(),
        "/v1/chat/completions"
    );
    assert_eq!(
        transport::endpoint(&model(
            "https://generativelanguage.googleapis.com/v1beta".into(),
            "gemini"
        ))
        .unwrap()
        .path(),
        "/v1beta/models/test-model:generateContent"
    );
}
#[tokio::test]
async fn protocols_and_redaction() {
    for provider in ["openai", "gemini"] {
        let body = if provider == "gemini" {
            json!({"candidates":[{"content":{"parts":[{"text":"test-secret output"}]}}],"usageMetadata":{"promptTokenCount":7,"candidatesTokenCount":3}})
        } else {
            json!({"choices":[{"message":{"content":"test-secret output"}}],"usage":{"prompt_tokens":7,"completion_tokens":3}})
        };
        let (url, worker) = server("200 OK", body.to_string());
        let (tx, rx) = watch::channel(false);
        let result = transport::generate(
            &model(url, provider),
            &ModelOptions::default(),
            &CallInput {
                model_id: "test".into(),
                kind: "generate".into(),
                prompt: "hello".into(),
            },
            Some(zeroize::Zeroizing::new("test-secret".into())),
            rx,
        )
        .await
        .unwrap();
        assert_eq!(result.text, "[REDACTED] output");
        assert_eq!(result.input_tokens, Some(7));
        assert_eq!(result.output_tokens, Some(3));
        let request = worker.join().unwrap();
        assert!(request.contains(if provider == "gemini" {
            "x-goog-api-key: test-secret"
        } else {
            "authorization: Bearer test-secret"
        }));
        assert!(!request.lines().next().unwrap().contains("test-secret"));
        drop(tx);
    }
}
#[tokio::test]
async fn http_errors_and_missing_usage() {
    let (url, worker) = server("401 Unauthorized", "secret-body".into());
    let (tx, rx) = watch::channel(false);
    let error = transport::generate(
        &model(url, "custom"),
        &ModelOptions::default(),
        &CallInput {
            model_id: "test".into(),
            kind: "test".into(),
            prompt: String::new(),
        },
        None,
        rx,
    )
    .await
    .err()
    .unwrap();
    assert_eq!(error, "HTTP_401");
    worker.join().unwrap();
    drop(tx);
    let value = transport::parse_response(
        &json!({"choices":[{"message":{"content":"answer"}}]}),
        false,
    )
    .unwrap();
    assert!(value.input_tokens.is_none());
    assert!(value.output_tokens.is_none());
    assert!(transport::parse_response(&json!({"error":{"message":"secret-body"}}), false).is_err());
}
#[tokio::test]
async fn cancellation_and_timeout() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    let m = model(url, "custom");
    let options = ModelOptions::default();
    let input = CallInput {
        model_id: "test".into(),
        kind: "test".into(),
        prompt: String::new(),
    };
    let (tx, mut rx) = watch::channel(false);
    let error = transport::generate_with_timeout(
        &m,
        &options,
        &input,
        None,
        &mut rx,
        Duration::from_millis(30),
    )
    .await
    .err()
    .unwrap();
    assert_eq!(error, "MODEL_TIMEOUT");
    tx.send(true).unwrap();
    let error = transport::generate(&m, &options, &input, None, rx)
        .await
        .err()
        .unwrap();
    assert_eq!(error, "MODEL_CANCELLED");
}
#[test]
fn gate_releases_on_drop() {
    let gate = RuntimeGate::default();
    let lease = gate.acquire().unwrap();
    assert!(gate.acquire().is_err());
    drop(lease);
    assert!(gate.acquire().is_ok());
}
