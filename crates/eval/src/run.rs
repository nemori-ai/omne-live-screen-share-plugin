//! The steps of a run, each reading what the one before left on disk: record, replay, ask.

use std::fmt::Write as _;

use std::{
    collections::VecDeque,
    env, fs,
    path::{Path, PathBuf},
    process::Command,
    sync::Mutex,
    thread,
};

use serde_json::{Value, json};

use crate::{
    arena, model,
    recording::{Recording, sha256},
    request,
    scenario::{self, About, Arena, Take},
    way::{self, Shown, Way},
};

/// How many questions are put to the model at once, unless `SCREEN_EVAL_AT_ONCE` says another number.
const AT_ONCE: usize = 8;

/// How many questions to put at once: the default, or what the environment says, between one and sixty-four.
fn at_once() -> usize {
    env::var("SCREEN_EVAL_AT_ONCE")
        .ok()
        .and_then(|said| said.parse::<usize>().ok())
        .map_or(AT_ONCE, |many| many.clamp(1, 64))
}

fn written(path: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| format!("{}: {error}", parent.display()))?;
    }
    fs::write(path, bytes).map_err(|error| format!("{}: {error}", path.display()))
}

/// Where the recording of a run is.
#[must_use]
pub fn recording_of(out: &Path) -> PathBuf {
    out.join("recording")
}

/// Renders the scenario into a recording, on its arena started afresh; the arena is taken down after.
///
/// A recording already there, whose files are what it lists, is kept as it is.
///
/// # Errors
///
/// When the arena does not come up, the renderer fails, or what it wrote is not what its manifest lists.
pub fn record(scenario: &Path, out: &Path) -> Result<String, String> {
    let into = recording_of(out);
    if let Ok(found) = Recording::open(&into) {
        return Ok(format!(
            "recording {} was already there\n",
            found.manifest.recording
        ));
    }
    let about: About = scenario::read(&scenario.join("about.json"))?;
    let eval = scenario.join("..").join("..");
    let at = eval.join("arenas").join(&about.arena);
    let arena: Arena = scenario::read(&at.join("arena.json"))?;
    let work = eval.join("work").join(&about.arena);
    arena::fetched(&arena, &work)?;
    let prepared = arena::prepared(&arena, &at, &work)?;
    let mut server = arena::serving(&arena, &at, &work)?;
    arena::up(&arena)?;
    let rendered = Command::new("node")
        .arg(eval.join("render").join("render.mjs"))
        .arg("--scenario")
        .arg(scenario)
        .args([
            "--base-url",
            &arena.base_url,
            "--image",
            &arena.image,
            "--out",
        ])
        .arg(&into)
        .output()
        .map_err(|error| format!("node: {error}"));
    arena::down(&arena)?;
    if let Some(server) = server.as_mut() {
        let _ = server.kill();
        let _ = server.wait();
    }
    let rendered = rendered?;
    if !rendered.status.success() {
        return Err(format!(
            "the renderer failed: {}",
            String::from_utf8_lossy(&rendered.stderr).trim()
        ));
    }
    let made = Recording::open(&into)?;
    Ok(format!(
        "{prepared}recording {} of {} takes\n",
        made.manifest.recording,
        made.takes().len()
    ))
}

/// What one way shows for one take, and the first request it makes of it.
fn prepared(
    recording: &Recording,
    take: &Take,
    clip: &str,
    way: Way,
    model: &str,
) -> Result<(Shown, Value), String> {
    let asks = take
        .sentences
        .iter()
        .find(|sentence| sentence.asks)
        .ok_or_else(|| format!("{}/{}: no sentence asks", take.data, take.question))?;
    let frame = |name: &str| recording.frame(name);
    let shown = way::shown(way, clip, &frame, way::span(asks.from, asks.to))?;
    let said: Vec<_> = take
        .sentences
        .iter()
        .filter(|sentence| sentence.to <= asks.to)
        .cloned()
        .collect();
    let request = request::first(model, &shown, &said);
    Ok((shown, request))
}

fn described(shown: &Shown) -> Value {
    json!({
        "text": shown.text,
        "pictures": shown.before.iter().flat_map(|(_, pictures)| pictures).chain(&shown.pictures).map(|jpeg| json!({ "bytes": jpeg.len(), "sha256": sha256(jpeg) })).collect::<Vec<_>>(),
        "before": shown.before.iter().map(|(words, _)| words).collect::<Vec<_>>(),
        "timeline": shown.timeline.iter().map(|screen| json!({
            "number": screen.number, "line": screen.line, "sha256": sha256(&screen.picture),
        })).collect::<Vec<_>>(),
    })
}

/// Where what a way shows for a take is written.
#[must_use]
pub fn replay_of(out: &Path, data: &str, question: &str, way: Way) -> PathBuf {
    under(out, "replay")
        .join(data)
        .join(question)
        .join(way.name())
}

/// Where the work of one setting of the knobs goes.
///
/// A run with a knob turned answers different pictures and different words, so it cannot share what a run on
/// the presets wrote: nothing on disk says which setting made it, and a reading taken from the wrong one would
/// carry the right name. One directory a setting keeps them apart.
pub(crate) fn under(out: &Path, what: &str) -> PathBuf {
    // An effort asks the same pictures and words of a model that thinks longer: kept apart for the same reason.
    let setting = [crate::way::knobs(), crate::way::effort()];
    let setting = match setting {
        [knobs, effort] if effort.is_empty() => knobs,
        [knobs, effort] if knobs.is_empty() => format!("effort={effort}"),
        [knobs, effort] => format!("{knobs},effort={effort}"),
    };
    if setting.is_empty() {
        return out.join(what);
    }
    let named: String = setting
        .chars()
        .map(|each| {
            if each.is_ascii_alphanumeric() {
                each
            } else {
                '-'
            }
        })
        .collect();
    out.join(format!("{what}-{named}"))
}

/// Replays every take under every way and writes what each shows and the request it makes: no model is asked.
///
/// # Errors
///
/// When the recording is not what it lists, or a take cannot be replayed or written.
pub fn replay(out: &Path, model: &str) -> Result<String, String> {
    let recording = Recording::open(&recording_of(out))?;
    let takes = recording.takes();
    for (data, question) in &takes {
        let (take, clip) = recording.take(data, question)?;
        for way in Way::asked() {
            let (shown, request) = prepared(&recording, &take, &clip, way, model)?;
            let into = replay_of(out, data, question, way);
            let pretty = |value: &Value| format!("{value:#}\n");
            written(
                &into.join("shown.json"),
                pretty(&described(&shown)).as_bytes(),
            )?;
            written(&into.join("request.json"), pretty(&request).as_bytes())?;
        }
    }
    Ok(format!(
        "replayed {} takes under {} ways\n",
        takes.len(),
        Way::asked().len()
    ))
}

/// Where the answer of one run of one take under one way is written.
#[must_use]
pub fn answer_of(out: &Path, data: &str, question: &str, way: Way, run: u64) -> PathBuf {
    under(out, "answers")
        .join(data)
        .join(question)
        .join(way.name())
        .join(run.to_string())
}

/// Puts every take under every way to the model, `runs` times each; an answer already on disk is not asked again.
///
/// # Errors
///
/// When the recording is not what it lists. A question the model could not be asked is counted and named, not
/// an error: the rest still run.
///
/// # Panics
///
/// When a thread that was asking panicked while it held the queue.
pub fn ask(out: &Path, model: &str, runs: u64, key: &str) -> Result<String, String> {
    let recording = Recording::open(&recording_of(out))?;
    let mut jobs = VecDeque::new();
    for (data, question) in recording.takes() {
        for way in Way::asked() {
            for run in 1..=runs {
                if !answer_of(out, &data, &question, way, run)
                    .join("answer.json")
                    .exists()
                {
                    jobs.push_back((data.clone(), question.clone(), way, run));
                }
            }
        }
    }
    let total = jobs.len();
    let jobs = Mutex::new(jobs);
    let failed = Mutex::new(Vec::new());
    let one = |data: &str, question: &str, way: Way, run: u64| -> Result<(), String> {
        let (take, clip) = recording.take(data, question)?;
        let (shown, request) = prepared(&recording, &take, &clip, way, model)?;
        let into = answer_of(out, data, question, way, run);
        let answer = model::answered(key, request, &shown.timeline, &into)?;
        let text = serde_json::to_string_pretty(&answer).map_err(|error| error.to_string())?;
        written(&into.join("answer.json"), text.as_bytes())
    };
    thread::scope(|scope| {
        for _ in 0..at_once() {
            scope.spawn(|| {
                loop {
                    let next = jobs.lock().expect("the queue is not poisoned").pop_front();
                    let Some((data, question, way, run)) = next else {
                        break;
                    };
                    if let Err(error) = one(&data, &question, way, run) {
                        failed
                            .lock()
                            .expect("the list is not poisoned")
                            .push(format!("{data}/{question}/{}/{run}: {error}", way.name()));
                    }
                }
            });
        }
    });
    let failed = failed.into_inner().expect("the list is not poisoned");
    let mut said = format!("asked {} of {total} questions\n", total - failed.len());
    for line in &failed {
        let _ = writeln!(said, "not asked: {line}");
    }
    Ok(said)
}
