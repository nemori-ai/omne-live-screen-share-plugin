//! The command line of the benchmark.

use std::fmt::Write as _;

use std::{env, fs, path::Path, process::ExitCode};

use screen_eval::{bench, inventory, report, run, same, sweep};
use screen_kernel::{
    kernel::Effect,
    params::Params,
    replay::{self, Written},
    selftest,
};

const USAGE: &str = "usage: screen-eval scenarios <scenarios dir>\n       screen-eval run <scenario dir> <run dir> [model] [runs]\n       screen-eval record <scenario dir> <run dir>\n       screen-eval replay <run dir> [model]\n       screen-eval ask <run dir> [model] [runs]\n       screen-eval report <scenario dir> <run dir> [model] [runs]\n       screen-eval report-all <scenarios dir> <bench dir> [model] [runs]\n       screen-eval sweep <scenarios dir> <bench dir> <knob> <value>...\n       screen-eval same <run dir> <run dir>\n       screen-eval picture-digests <frame.png>...\n       screen-eval replay-digests <clip dir>\n       screen-eval replay-pictures <clip dir> <out dir>\nThe model is asked with the key in OPENROUTER_API_KEY.";
const MODEL: &str = "anthropic/claude-haiku-5.5";
const RUNS: u64 = 3;

fn model_of(given: Option<&String>) -> &str {
    given.map_or(MODEL, String::as_str)
}

fn runs_of(given: Option<&String>) -> Result<u64, String> {
    given.map_or(Ok(RUNS), |text| {
        text.parse()
            .map_err(|_| format!("the number of runs is no number: {text}"))
    })
}

fn key() -> Result<String, String> {
    env::var("OPENROUTER_API_KEY").map_err(|_| "OPENROUTER_API_KEY is not set".to_owned())
}

/// The whole of a run: record, replay, ask, report. Each step keeps what is already on disk.
fn run_all(scenario: &Path, out: &Path, model: &str, runs: u64) -> Result<String, String> {
    let mut said = run::record(scenario, out)?;
    said.push_str(&run::replay(out, model)?);
    said.push_str(&run::ask(out, model, runs, &key()?)?);
    said.push_str(&report::report(scenario, out, model, runs)?);
    Ok(said)
}

fn same(one: &Path, other: &Path) -> Result<String, String> {
    let found = same::compared(one, other)?;
    let mut said = format!(
        "files {}, differing {}\n",
        found.files,
        found.differing.len()
    );
    for name in &found.differing {
        let _ = writeln!(said, "differs: {}", name.display());
    }
    if found.differing.is_empty() {
        Ok(said)
    } else {
        Err(said)
    }
}

/// What the kernel answers for a clip: its `trace.txt` run over the frames in its `frames` directory.
fn replay_digests(clip: &Path) -> Result<String, String> {
    let trace = fs::read_to_string(clip.join("trace.txt"))
        .map_err(|error| format!("trace.txt: {error}"))?;
    let frame = |name: &str| fs::read(clip.join("frames").join(format!("{name}.png"))).ok();
    Ok(selftest::replay_digests(&trace, &frame))
}

/// Replays a clip with the lean preset and writes every picture it kept or showed, and the effects as text.
fn replay_pictures(clip: &Path, out: &Path) -> Result<String, String> {
    let trace = fs::read_to_string(clip.join("trace.txt"))
        .map_err(|error| format!("trace.txt: {error}"))?;
    let frame = |name: &str| fs::read(clip.join("frames").join(format!("{name}.png"))).ok();
    let effects = replay::run(&trace, Params::LEAN, &frame).map_err(|error| error.to_string())?;
    fs::create_dir_all(out).map_err(|error| format!("{}: {error}", out.display()))?;
    let save = |name: String, bytes: &[u8]| {
        fs::write(out.join(&name), bytes).map_err(|error| format!("{name}: {error}"))
    };
    let mut entries = 0;
    for effect in &effects {
        match effect {
            Effect::Keep(kept) => save(format!("screen-{:03}.jpg", kept.shot.id.0), &kept.picture)?,
            Effect::Entry(entry) => {
                entries += 1;
                for (number, picture) in (1..).zip(&entry.pictures) {
                    if let Some(bytes) = &picture.bytes {
                        save(
                            format!("entry-{entries:03}-picture-{number}-{:?}.jpg", picture.kind),
                            bytes,
                        )?;
                    }
                }
            }
            _ => {}
        }
    }
    save(
        "effects.txt".to_owned(),
        Written(&effects).to_string().as_bytes(),
    )?;
    Ok(format!(
        "wrote {} effects to {}\n",
        effects.len(),
        out.display()
    ))
}

fn picture_digests(frames: &[String]) -> Result<String, String> {
    frames
        .iter()
        .map(|path| {
            fs::read(path)
                .map(|png| selftest::picture_digests(&png))
                .map_err(|error| format!("{path}: {error}"))
        })
        .collect()
}

#[expect(
    clippy::print_stdout,
    clippy::print_stderr,
    reason = "a command line prints what it found"
)]
fn main() -> ExitCode {
    let args: Vec<String> = env::args().skip(1).collect();
    let answer = match args.split_first().map(|(name, rest)| (name.as_str(), rest)) {
        Some(("run", [scenario, out, rest @ ..])) if rest.len() <= 2 => runs_of(rest.get(1))
            .and_then(|runs| {
                run_all(
                    Path::new(scenario),
                    Path::new(out),
                    model_of(rest.first()),
                    runs,
                )
            }),
        Some(("scenarios", [dir])) => inventory::checked(Path::new(dir)),
        Some(("record", [scenario, out])) => run::record(Path::new(scenario), Path::new(out)),
        Some(("replay", [out, rest @ ..])) if rest.len() <= 1 => {
            run::replay(Path::new(out), model_of(rest.first()))
        }
        Some(("ask", [out, rest @ ..])) if rest.len() <= 2 => runs_of(rest.get(1))
            .and_then(|runs| run::ask(Path::new(out), model_of(rest.first()), runs, &key()?)),
        Some(("report", [scenario, out, rest @ ..])) if rest.len() <= 2 => runs_of(rest.get(1))
            .and_then(|runs| {
                report::report(
                    Path::new(scenario),
                    Path::new(out),
                    model_of(rest.first()),
                    runs,
                )
            }),
        Some(("report-all", [scenarios, at, rest @ ..])) if rest.len() <= 2 => runs_of(rest.get(1))
            .and_then(|runs| {
                let at = Path::new(at);
                bench::report_all(
                    Path::new(scenarios),
                    at,
                    model_of(rest.first()),
                    runs,
                    &bench::report_into(at),
                )
            }),
        Some(("sweep", [scenarios, at, knob, values @ ..])) if !values.is_empty() => {
            sweep::Knob::named(knob)
                .ok_or_else(|| {
                    format!(
                        "no such knob: {knob}; try {}",
                        sweep::Knob::NAMES.join(", ")
                    )
                })
                .and_then(|knob| {
                    let numbers: Result<Vec<u64>, String> = values
                        .iter()
                        .map(|text| text.parse().map_err(|_| format!("not a number: {text}")))
                        .collect();
                    let at = Path::new(at);
                    sweep::sweep(
                        Path::new(scenarios),
                        at,
                        knob,
                        &numbers?,
                        &bench::report_into(at),
                    )
                })
        }
        Some(("same", [one, other])) => same(Path::new(one), Path::new(other)),
        Some(("picture-digests", frames)) => picture_digests(frames),
        Some(("replay-digests", [clip])) => replay_digests(Path::new(clip)),
        Some(("replay-pictures", [clip, out])) => replay_pictures(Path::new(clip), Path::new(out)),
        _ => {
            eprintln!("{USAGE}");
            return ExitCode::from(2);
        }
    };
    match answer {
        Ok(text) => {
            print!("{text}");
            ExitCode::SUCCESS
        }
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}
