//! The request a way of working puts to the model: a pure function of the take, so two runs build the same bytes.

use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};

use crate::{
    scenario::Sentence,
    way::{Screen, Shown},
};

const SYSTEM: &str = "You are the assistant in a voice call. What the person said is given to you as text, each \
sentence with when it was said. Answer the last thing they asked, in the language they asked in, in one or two \
sentences. Then end with a line `ANSWER: <the answer alone>`: a number without unit or currency sign, or the \
exact text asked for, or a comma-separated list. If you cannot know the answer, end with `ANSWER: unknown`.";

const TOOLS_NOTE: &str = "The screens kept during this call are on its timeline: `screen_timeline` lists them, \
`screen_look` shows one.";

/// Output token ceiling: roomy enough for extended reasoning on any model, while bounding runaway loops.
const MAX_TOKENS: u64 = 32_000;

/// The name of the tool that lists the timeline.
pub const TIMELINE: &str = "screen_timeline";
/// The name of the tool that shows one screen.
pub const LOOK: &str = "screen_look";

/// A picture as a part of a message.
#[must_use]
pub fn picture(jpeg: &[u8]) -> Value {
    let data = STANDARD.encode(jpeg);
    json!({ "type": "image_url", "image_url": { "url": format!("data:image/jpeg;base64,{data}") } })
}

fn text(words: impl Into<String>) -> Value {
    json!({ "type": "text", "text": words.into() })
}

fn seconds(ms: u64) -> String {
    format!("{}.{}s", ms / 1000, (ms % 1000) / 100)
}

fn tools() -> Value {
    json!([
        { "type": "function", "function": {
            "name": TIMELINE,
            "description": "Lists the screens kept during this call so far, one a line: its number, when it was shown and what it was.",
            "parameters": { "type": "object", "properties": {}, "additionalProperties": false },
        } },
        { "type": "function", "function": {
            "name": LOOK,
            "description": "Shows one kept screen as a picture.",
            "parameters": {
                "type": "object",
                "properties": { "screen": { "type": "integer", "description": "The number of the screen, as an entry or the timeline names it." } },
                "required": ["screen"],
                "additionalProperties": false,
            },
        } },
    ])
}

/// The first request of a question: what this way shows, then what the person said.
#[must_use]
pub fn first(model: &str, shown: &Shown, said: &[Sentence]) -> Value {
    let mut content = Vec::new();
    let with_tools = !shown.timeline.is_empty();
    // What a hand-over carries from the sentences before comes first, as it was written then.
    for (words, pictures) in &shown.before {
        content.push(text(words.clone()));
        content.extend(pictures.iter().map(|jpeg| picture(jpeg)));
    }
    if !shown.text.is_empty() {
        let words = if with_tools {
            format!("{}\n{TOOLS_NOTE}", shown.text)
        } else {
            shown.text.clone()
        };
        content.push(text(words));
    }
    content.extend(shown.pictures.iter().map(|jpeg| picture(jpeg)));
    let heard: Vec<String> = said
        .iter()
        .map(|sentence| {
            format!(
                "- ({} to {}) {}",
                seconds(sentence.from),
                seconds(sentence.to),
                sentence.text
            )
        })
        .collect();
    content.push(text(format!("The person said:\n{}", heard.join("\n"))));
    let mut request = json!({
        "model": model,
        "max_tokens": MAX_TOKENS,
        "usage": { "include": true },
        "messages": [
            { "role": "system", "content": SYSTEM },
            { "role": "user", "content": content },
        ],
    });
    if with_tools {
        request["tools"] = tools();
    }
    let effort = crate::way::effort();
    if !effort.is_empty() {
        request["reasoning"] = json!({ "effort": effort });
    }
    request
}

/// What a tool answers, as the messages to add: its words, and after them the picture it showed, if any.
#[must_use]
pub fn tool_answer(name: &str, arguments: &Value, timeline: &[Screen]) -> (String, Option<Value>) {
    match name {
        TIMELINE => (
            timeline
                .iter()
                .map(|screen| screen.line.clone())
                .collect::<Vec<_>>()
                .join("\n"),
            None,
        ),
        LOOK => {
            let wanted = arguments.get("screen").and_then(Value::as_u64);
            match timeline
                .iter()
                .find(|screen| Some(u64::from(screen.number)) == wanted)
            {
                Some(screen) => (
                    format!("Screen #{} follows as a picture.", screen.number),
                    Some(json!({ "role": "user", "content": [
                        text(format!("Screen #{}:", screen.number)),
                        picture(&screen.picture),
                    ] })),
                ),
                None => ("There is no such screen on the timeline.".to_owned(), None),
            }
        }
        _ => ("There is no such tool.".to_owned(), None),
    }
}
