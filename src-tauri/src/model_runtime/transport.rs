use super::{CallInput, ModelOptions};
use crate::database::{models::ModelConfig, Result};
use reqwest::{header::HeaderValue, redirect::Policy, Client, Url};
use serde_json::{json, Value};
use std::time::Duration;
use tokio::sync::watch;
use zeroize::Zeroizing;

pub struct Generated {
    pub text: String,
    pub input_tokens: Option<i64>,
    pub output_tokens: Option<i64>,
}
pub fn endpoint(model: &ModelConfig) -> Result<Url> {
    let mut url = Url::parse(&model.base_url).map_err(|_| "MODEL_URL")?;
    let host = url.host_str().unwrap_or("").trim_matches(['[', ']']);
    let loopback = host == "localhost"
        || host
            .parse::<std::net::IpAddr>()
            .is_ok_and(|ip| ip.is_loopback());
    if !(url.scheme() == "https" || (url.scheme() == "http" && loopback))
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
        || url.host().is_none()
    {
        return Err("MODEL_URL".into());
    }
    let path = url.path().trim_end_matches('/').to_owned();
    if model.provider == "gemini" {
        if !model
            .model_name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"-_.".contains(&b))
            || model.model_name.is_empty()
        {
            return Err("MODEL_NAME".into());
        }
        url.set_path(&format!(
            "{path}/models/{}:generateContent",
            model.model_name
        ));
    } else {
        url.set_path(&format!("{path}/chat/completions"));
    }
    Ok(url)
}
pub async fn generate(
    model: &ModelConfig,
    options: &ModelOptions,
    input: &CallInput,
    secret: Option<Zeroizing<String>>,
    mut cancel: watch::Receiver<bool>,
) -> Result<Generated> {
    generate_with_timeout(
        model,
        options,
        input,
        secret,
        &mut cancel,
        Duration::from_secs(60),
    )
    .await
}
pub(crate) async fn generate_with_timeout(
    model: &ModelConfig,
    options: &ModelOptions,
    input: &CallInput,
    secret: Option<Zeroizing<String>>,
    cancel: &mut watch::Receiver<bool>,
    timeout: Duration,
) -> Result<Generated> {
    input.validate()?;
    options.validate()?;
    let url = endpoint(model)?;
    let client = Client::builder()
        .retry(reqwest::retry::never())
        .redirect(Policy::none())
        .connect_timeout(Duration::from_secs(10))
        .timeout(timeout)
        .no_proxy()
        .build()
        .map_err(|_| "MODEL_NETWORK")?;
    let prompt = if input.kind == "test" {
        "Reply with OK."
    } else {
        &input.prompt
    };
    let gemini = model.provider == "gemini";
    let mut body = if gemini {
        json!({"contents":[{"role":"user","parts":[{"text":prompt}]}],"generationConfig":{"maxOutputTokens":options.max_output_tokens}})
    } else {
        let mut messages = vec![];
        if options.supports_system && !options.system_prompt.is_empty() {
            messages.push(json!({"role":"system","content":options.system_prompt}));
        }
        messages.push(json!({"role":"user","content":prompt}));
        // Custom compatibility servers commonly accept max_tokens; OpenAI uses its current field.
        let limit = if model.provider == "custom" {
            "max_tokens"
        } else {
            "max_completion_tokens"
        };
        let mut body = json!({"model":model.model_name,"messages":messages,"stream":false});
        body[limit] = json!(options.max_output_tokens);
        body
    };
    if gemini && options.supports_system && !options.system_prompt.is_empty() {
        body["systemInstruction"] = json!({"parts":[{"text":options.system_prompt}]});
    }
    let mut request = client.post(url).json(&body);
    if let Some(secret) = secret.as_ref() {
        let value = Zeroizing::new(if gemini {
            secret.to_string()
        } else {
            format!("Bearer {}", secret.as_str())
        });
        let mut header = HeaderValue::from_str(&value).map_err(|_| "CREDENTIAL_INVALID")?;
        header.set_sensitive(true);
        request = request.header(
            if gemini {
                "x-goog-api-key"
            } else {
                "authorization"
            },
            header,
        );
    }
    let operation = async {
        let mut response = request.send().await.map_err(network_error)?;
        if !response.status().is_success() {
            return Err(format!("HTTP_{}", response.status().as_u16()));
        }
        let mut bytes = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(network_error)? {
            if bytes.len() + chunk.len() > 2 * 1024 * 1024 {
                return Err("MODEL_RESPONSE_LIMIT".into());
            }
            bytes.extend_from_slice(&chunk);
        }
        let value: Value = serde_json::from_slice(&bytes).map_err(|_| "MODEL_RESPONSE")?;
        let mut result = parse_response(&value, gemini)?;
        // Never allow an echoed credential to reach UI or persisted content.
        if let Some(secret) = secret.as_ref() {
            result.text = result.text.replace(secret.as_str(), "[REDACTED]");
        }
        Ok(result)
    };
    if *cancel.borrow() {
        return Err("MODEL_CANCELLED".into());
    }
    tokio::select! { biased;
        _=cancel.changed()=>Err("MODEL_CANCELLED".into()),
        result=operation=>result,
    }
}
fn network_error(error: reqwest::Error) -> String {
    if error.is_timeout() {
        "MODEL_TIMEOUT"
    } else {
        "MODEL_NETWORK"
    }
    .into()
}
fn token(value: &Value) -> Option<i64> {
    value.as_i64().filter(|n| *n >= 0 && *n <= 1_000_000_000)
}
pub(crate) fn parse_response(value: &Value, gemini: bool) -> Result<Generated> {
    let text = if gemini {
        value["candidates"][0]["content"]["parts"]
            .as_array()
            .map(|parts| {
                parts
                    .iter()
                    .filter_map(|p| p["text"].as_str())
                    .collect::<Vec<_>>()
                    .join("\n")
            })
    } else {
        value["choices"][0]["message"]["content"]
            .as_str()
            .map(str::to_owned)
    }
    .filter(|s| !s.trim().is_empty())
    .ok_or("MODEL_EMPTY")?;
    let (input_tokens, output_tokens) = if gemini {
        (
            token(&value["usageMetadata"]["promptTokenCount"]),
            token(&value["usageMetadata"]["candidatesTokenCount"]),
        )
    } else {
        (
            token(&value["usage"]["prompt_tokens"]),
            token(&value["usage"]["completion_tokens"]),
        )
    };
    Ok(Generated {
        text,
        input_tokens,
        output_tokens,
    })
}
