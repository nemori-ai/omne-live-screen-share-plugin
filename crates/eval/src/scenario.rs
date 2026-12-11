//! What a scenario and its recording hold on disk, as the benchmark reads them.

use std::{collections::BTreeMap, fs, path::Path};

use serde::{Deserialize, de::DeserializeOwned};

use crate::grade::Judge;

/// What a scenario says of itself.
#[derive(Debug, Clone, Deserialize)]
pub struct About {
    /// Its name among the scenarios.
    pub id: String,
    /// One of the five domains.
    pub domain: String,
    /// Easy, middle or hard.
    pub tier: String,
    /// Which arena it plays on.
    pub arena: String,
    /// Which of the three layers its arena and data are taken at.
    pub layer: u32,
    /// Which data it is played over.
    pub data: String,
    /// Under what that data may be used.
    pub licence: String,
    /// The generator or catalogue the data is from, where one must be named: a sentence, or a record of fields.
    #[serde(default)]
    pub source: Option<serde_json::Value>,
    /// Its version: it changes when the script or a question does.
    pub version: u32,
}

/// One piece of data a scenario is played over.
#[derive(Debug, Clone, Deserialize)]
pub struct Piece {
    /// Its name among the pieces, as answers and runs name it.
    pub id: String,
    /// Everything else it holds, which the words of a take are filled from.
    #[serde(flatten)]
    pub fields: BTreeMap<String, serde_json::Value>,
}

/// One thing that happens during a take.
#[derive(Debug, Clone, Deserialize)]
pub struct Event {
    /// The words said, where this event is someone speaking.
    #[serde(default)]
    pub say: Option<String>,
}

/// One take of a script: the question it asks and what happens while it is asked.
#[derive(Debug, Clone, Deserialize)]
pub struct Played {
    /// Which question this take asks.
    pub question: String,
    /// What happens during it, in order.
    #[serde(default)]
    pub events: Vec<Event>,
}

/// How a scenario is played, as the list of scenarios reads it.
#[derive(Debug, Clone, Deserialize)]
pub struct Script {
    /// Whether a style may be injected to still what moves; false where the arena's pages forbid an inline one.
    #[serde(default = "yes")]
    pub freeze: bool,
    /// The pieces of data it is played over.
    pub data: Vec<Piece>,
    /// Its takes, one a question.
    pub takes: Vec<Played>,
}

/// How an arena is started.
#[derive(Debug, Clone, Deserialize)]
pub struct Arena {
    /// The image, by digest.
    pub image: String,
    /// The platform the image is built for.
    pub platform: String,
    /// The name the container is given, and removed by.
    pub container: String,
    /// The ports published, each as `host:container`.
    pub ports: Vec<String>,
    /// Where its pages are once it is up.
    pub base_url: String,
    /// How it is known to be up.
    pub ready: Ready,
    /// What else to run beside the container while the arena is up, if anything.
    #[serde(default)]
    pub serve: Option<Serve>,
    /// Files to fetch before the arena is started, each by URL and digest.
    #[serde(default)]
    pub fetch: Vec<Fetch>,
    /// A script that builds the arena's pages from what was fetched, if it needs one.
    #[serde(default)]
    pub prepare: Option<String>,
    /// What the container is given in its environment.
    #[serde(default)]
    pub env: std::collections::BTreeMap<String, String>,
}

/// A server of pages or documents that runs beside the container.
#[derive(Debug, Clone, Deserialize)]
pub struct Serve {
    /// The directory of pages it serves, under the arena's own directory.
    pub root: String,
    /// The port it listens on.
    pub port: u16,
    /// The documents it hands to the container over WOPI, under the work directory.
    #[serde(default)]
    pub wopi: Vec<String>,
}

/// A file the arena needs, from somewhere else.
#[derive(Debug, Clone, Deserialize)]
pub struct Fetch {
    /// Where it comes from.
    pub url: String,
    /// Where it is put, under the work directory.
    pub into: String,
    /// What it must be.
    pub sha256: String,
}

/// How an arena is known to be up.
#[derive(Debug, Clone, Deserialize)]
pub struct Ready {
    /// The path asked for.
    pub path: String,
    /// The status it answers once it is up.
    pub status: u16,
    /// How long to wait for that, in seconds.
    pub within_seconds: u64,
}

/// One question of a scenario.
#[derive(Debug, Clone, Deserialize)]
pub struct Question {
    /// Its name within the scenario.
    pub id: String,
    /// How a reply is judged.
    pub judge: Judge,
    /// Whether the answer is only on the screen.
    pub needs_picture: bool,
    /// The stated answer for each piece of data.
    pub answer: BTreeMap<String, String>,
}

/// The questions of a scenario.
#[derive(Debug, Clone, Deserialize)]
pub struct Questions {
    /// Each question.
    pub questions: Vec<Question>,
}

/// What the author of a scenario wrote down before its first run.
#[derive(Debug, Clone, Deserialize)]
pub struct Prediction {
    /// For each way of working, for each question: will it answer right?
    pub ways: BTreeMap<String, BTreeMap<String, bool>>,
}

/// One sentence the person said.
#[derive(Debug, Clone, Deserialize)]
pub struct Sentence {
    /// When it started, in milliseconds on the clock of the take.
    pub from: u64,
    /// When it ended.
    pub to: u64,
    /// Its words.
    pub text: String,
    /// Whether it is the question.
    pub asks: bool,
}

/// One take of a recording: one question asked over one piece of data.
#[derive(Debug, Clone, Deserialize)]
pub struct Take {
    /// Which piece of data.
    pub data: String,
    /// Which question.
    pub question: String,
    /// What the person said, in order.
    pub sentences: Vec<Sentence>,
}

/// What a recording lists of itself.
#[derive(Debug, Clone, Deserialize)]
pub struct Manifest {
    /// The scenario it was rendered from.
    pub scenario: String,
    /// The version of that scenario.
    pub version: u32,
    /// The image of the arena it was rendered on.
    pub image: String,
    /// One digest over every file: the name of this recording.
    pub recording: String,
    /// Every file and its SHA-256.
    pub files: BTreeMap<String, String>,
}

/// What a script says of freezing when it says nothing.
fn yes() -> bool {
    true
}

/// Reads one JSON file.
///
/// # Errors
///
/// When the file cannot be read or is not of this shape; the error names the file.
pub fn read<T: DeserializeOwned>(path: &Path) -> Result<T, String> {
    let text = fs::read_to_string(path).map_err(|error| format!("{}: {error}", path.display()))?;
    serde_json::from_str(&text).map_err(|error| format!("{}: {error}", path.display()))
}
