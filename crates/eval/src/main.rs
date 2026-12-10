//! The command line of the benchmark.

use std::{env, fs, path::Path, process::ExitCode};

use screen_kernel::{
    kernel::Effect,
    params::Params,
    replay::{self, Written},
    selftest,
};

const USAGE: &str = "usage: screen-eval picture-digests <frame.png>...\n       screen-eval replay-digests <clip dir>\n       screen-eval replay-pictures <clip dir> <out dir>";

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
