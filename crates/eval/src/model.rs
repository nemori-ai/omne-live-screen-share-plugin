//! Putting a request to the model and reading its reply and what it used. The key goes to the header alone.

use std::{
    fs,
    io::Write,
    path::Path,
    process::{Command, Stdio},
};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::{request, way::Screen};

const ENDPOINT: &str = "https://openrouter.ai/api/v1/chat/completions";
/// How many times the model may call a tool before it has to answer.
const MAX_TOOL_ROUNDS: usize = 3;

/// What a question used, summed over its steps.
#[derive(Debug, Clone, Copy, PartialEq, Default, Serialize, Deserialize)]
pub struct Usage {
    /// Tokens read.
    pub prompt: u64,
    /// Of those, tokens read from the cache.
    pub cached: u64,
    /// Tokens written.
    pub completion: u64,
    /// Of those, tokens of thinking.
    #[serde(default)]
    pub reasoning: u64,
    /// What it cost, in dollars, as the gateway states it.
    pub cost: f64,
}

/// What the model answered to one question.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Answer {
    /// Its last words.
    pub reply: String,
    /// How many requests it took.
    pub steps: u64,
    /// The tools it called, in order.
    pub tools: Vec<String>,
    /// What it used.
    pub usage: Usage,
}

fn post(key: &str, body: &Path) -> Result<Value, String> {
    // A model asked to think may take minutes before its first word.
    let seconds = if crate::way::effort().is_empty() {
        "180"
    } else {
        "900"
    };
    let mut child = Command::new("curl")
        .args([
            "-sS",
            "-m",
            seconds,
            "--retry",
            "2",
            "--retry-all-errors",
            ENDPOINT,
        ])
        .args(["-H", "@-", "-H", "Content-Type: application/json"])
        .arg("--data-binary")
        .arg(format!("@{}", body.display()))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| format!("curl: {error}"))?;
    child
        .stdin
        .take()
        .ok_or("curl has no input")?
        .write_all(format!("Authorization: Bearer {key}").as_bytes())
        .map_err(|error| format!("curl: {error}"))?;
    let output = child
        .wait_with_output()
        .map_err(|error| format!("curl: {error}"))?;
    if !output.status.success() {
        return Err(format!(
            "curl: {}",
            String::from_utf8_lossy(&output.stderr).trim()
        ));
    }
    let answer: Value = serde_json::from_slice(&output.stdout)
        .map_err(|error| format!("the reply is no JSON: {error}"))?;
    match answer.get("error") {
        Some(error) => Err(format!("the gateway answered an error: {error}")),
        None => Ok(answer),
    }
}

fn add(total: &mut Usage, answer: &Value) {
    let usage = &answer["usage"];
    let number = |value: &Value| value.as_u64().unwrap_or(0);
    total.prompt += number(&usage["prompt_tokens"]);
    total.completion += number(&usage["completion_tokens"]);
    total.cached += number(&usage["prompt_tokens_details"]["cached_tokens"]);
    total.reasoning += number(&usage["completion_tokens_details"]["reasoning_tokens"]);
    total.cost += usage["cost"].as_f64().unwrap_or(0.0);
}

/// Puts a question to the model and follows its calls of the timeline's tools until it answers.
///
/// Every request is written under `record` before it is sent, without the key.
///
/// # Errors
///
/// When the request cannot be written or sent, or the gateway answers an error.
pub fn answered(
    key: &str,
    mut request: Value,
    timeline: &[Screen],
    record: &Path,
) -> Result<Answer, String> {
    fs::create_dir_all(record).map_err(|error| format!("{}: {error}", record.display()))?;
    let mut usage = Usage::default();
    let mut tools = Vec::new();
    let mut step = 1_u64;
    loop {
        let body = record.join(format!("request-{step}.json"));
        fs::write(&body, request.to_string())
            .map_err(|error| format!("{}: {error}", body.display()))?;
        let answer = post(key, &body)?;
        add(&mut usage, &answer);
        let message = answer["choices"][0]["message"].clone();
        let calls = message["tool_calls"]
            .as_array()
            .cloned()
            .unwrap_or_default();
        let rounds = usize::try_from(step).unwrap_or(usize::MAX);
        if calls.is_empty() || rounds > MAX_TOOL_ROUNDS {
            return Ok(Answer {
                reply: message["content"].as_str().unwrap_or_default().to_owned(),
                steps: step,
                tools,
                usage,
            });
        }
        let messages = request["messages"]
            .as_array_mut()
            .ok_or("the request has no messages")?;
        messages.push(message);
        let mut pictures = Vec::new();
        for call in &calls {
            let name = call["function"]["name"].as_str().unwrap_or_default();
            let arguments: Value = call["function"]["arguments"]
                .as_str()
                .and_then(|text| serde_json::from_str(text).ok())
                .unwrap_or(Value::Null);
            let (words, picture) = request::tool_answer(name, &arguments, timeline);
            tools.push(name.to_owned());
            messages.push(json!({ "role": "tool", "tool_call_id": call["id"], "content": words }));
            pictures.extend(picture);
        }
        messages.extend(pictures);
        if rounds == MAX_TOOL_ROUNDS {
            // The last round: it has to answer with what it has.
            request["tool_choice"] = json!("none");
        }
        step += 1;
    }
}
