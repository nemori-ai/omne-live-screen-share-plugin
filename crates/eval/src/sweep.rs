//! Sweeping one parameter on the cheapest step of the ladder: the kernel is replayed, no model is asked.

use std::{collections::BTreeMap, fmt::Write as _, fs, path::Path};

use screen_kernel::{
    encode::Encoding,
    kernel::{Effect, Picture},
    params::Params,
};
use serde::Serialize;

/// The parameters with every knob named in `said` turned, as `long-edge=640,max-pictures=2`.
///
/// # Errors
///
/// When a name is no knob of this kernel, or a value is no number; the error names what was not understood.
pub fn turned_by(params: Params, said: &str) -> Result<Params, String> {
    said.split(',')
        .map(str::trim)
        .filter(|one| !one.is_empty())
        // How many entries a hand-over carries is a setting of the run, not of the kernel: `way::carried` reads it.
        .filter(|one| !one.starts_with("carry="))
        .try_fold(params, |params, one| {
            let (name, value) = one
                .split_once('=')
                .ok_or_else(|| format!("no `=` in `{one}`: write it as `long-edge=640`"))?;
            let knob = Knob::named(name.trim())
                .ok_or_else(|| format!("no such knob: {name}; try {}", Knob::NAMES.join(", ")))?;
            let to: u64 = value
                .trim()
                .parse()
                .map_err(|_| format!("not a number: {value}"))?;
            Ok(knob.turned(params, to))
        })
}

/// How many bytes of picture one entry sends.
///
/// A picture of a whole screen carries no bytes of its own: the request takes them from the screen it names, which
/// `held` holds by its number. Counting only the bytes an entry carries itself makes every parameter cost alike.
#[must_use]
pub fn carried(pictures: &[Picture], held: &BTreeMap<u32, usize>) -> usize {
    pictures
        .iter()
        .map(|one| {
            one.bytes
                .as_ref()
                .map_or_else(|| held.get(&one.shot.0).copied().unwrap_or(0), Vec::len)
        })
        .sum()
}

use crate::{
    recording::Recording,
    run::recording_of,
    scenario::{self, About},
};

/// A parameter a sweep can turn.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[non_exhaustive]
pub enum Knob {
    /// From how many thousandths of the cells a change counts as a change of the screen.
    SmallPerMille,
    /// From how many thousandths it counts as another screen.
    BigPerMille,
    /// How long a screen that moved shows the same frame before it is kept.
    SettleMs,
    /// The longer side of a picture, in pixels.
    LongEdge,
    /// How many pictures one entry carries at most.
    MaxPictures,
    /// How hard a picture is squeezed, from 1 to 100.
    Quality,
    /// The side of the square cut around a rest of the pointer, in pixels of the frame.
    CloseUp,
    /// How many of the screens shown before a sentence its entry carries.
    Earlier,
}

impl Knob {
    /// The knob of that name.
    #[must_use]
    pub fn named(name: &str) -> Option<Self> {
        match name {
            "small-per-mille" => Some(Self::SmallPerMille),
            "big-per-mille" => Some(Self::BigPerMille),
            "settle-ms" => Some(Self::SettleMs),
            "long-edge" => Some(Self::LongEdge),
            "max-pictures" => Some(Self::MaxPictures),
            "quality" => Some(Self::Quality),
            "close-up" => Some(Self::CloseUp),
            "earlier" => Some(Self::Earlier),
            _ => None,
        }
    }

    /// Its name, the one a sweep takes.
    #[must_use]
    pub fn name(self) -> &'static str {
        match self {
            Self::SmallPerMille => "small-per-mille",
            Self::BigPerMille => "big-per-mille",
            Self::SettleMs => "settle-ms",
            Self::LongEdge => "long-edge",
            Self::MaxPictures => "max-pictures",
            Self::Quality => "quality",
            Self::CloseUp => "close-up",
            Self::Earlier => "earlier",
        }
    }

    /// The names a sweep takes.
    pub const NAMES: [&'static str; 8] = [
        "small-per-mille",
        "big-per-mille",
        "settle-ms",
        "long-edge",
        "max-pictures",
        "quality",
        "close-up",
        "earlier",
    ];

    /// The same parameters with this knob at this value.
    #[must_use]
    pub fn turned(self, params: Params, to: u64) -> Params {
        let small = u32::try_from(to).unwrap_or(u32::MAX);
        match self {
            Self::SmallPerMille => Params {
                small_per_mille: small,
                ..params
            },
            Self::BigPerMille => Params {
                big_per_mille: small,
                ..params
            },
            Self::SettleMs => Params {
                settle_ms: to,
                ..params
            },
            Self::LongEdge => Params {
                long_edge: small,
                ..params
            },
            Self::MaxPictures => Params {
                max_pictures: usize::try_from(to).unwrap_or(1).max(1),
                ..params
            },
            Self::Quality => Params {
                encoding: Encoding::Jpeg {
                    quality: u8::try_from(to.clamp(1, 100)).unwrap_or(82),
                },
                ..params
            },
            Self::CloseUp => Params {
                close_up: small.max(1),
                ..params
            },
            // An entry that carries earlier screens needs room for them beside the screens of its sentence.
            Self::Earlier => {
                let earlier = usize::try_from(to).unwrap_or(usize::MAX);
                Params {
                    earlier,
                    max_pictures: params.max_pictures.max(earlier.saturating_add(4)),
                    ..params
                }
            }
        }
    }
}

/// What one setting of a knob came to, over every question of every scenario.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Point {
    /// What the knob was set to.
    pub at: u64,
    /// How many questions were replayed.
    pub questions: usize,
    /// Pictures an entry carried, per question.
    pub pictures: f64,
    /// Bytes those pictures were, per question.
    pub bytes: f64,
    /// Screens kept on the timeline, per question.
    pub kept: f64,
    /// Questions whose entry carried no picture at all.
    pub without: usize,
}

fn mean(sum: usize, many: usize) -> f64 {
    if many == 0 {
        return 0.0;
    }
    #[expect(
        clippy::cast_precision_loss,
        clippy::as_conversions,
        reason = "counts far below 2^52"
    )]
    let (sum, many) = (sum as f64, many as f64);
    sum / many
}

/// Replays every recorded question at one setting of one knob.
///
/// # Errors
///
/// When a recording cannot be read or replayed.
pub fn at(scenarios: &Path, bench: &Path, knob: Knob, to: u64) -> Result<Point, String> {
    let params = knob.turned(Params::LEAN, to);
    let mut point = Point {
        at: to,
        questions: 0,
        pictures: 0.0,
        bytes: 0.0,
        kept: 0.0,
        without: 0,
    };
    let (mut pictures, mut bytes, mut kept) = (0, 0, 0);
    let mut names: Vec<String> = fs::read_dir(scenarios)
        .map_err(|error| format!("{}: {error}", scenarios.display()))?
        .filter_map(|entry| Some(entry.ok()?.file_name().to_string_lossy().into_owned()))
        .collect();
    names.sort();
    for name in names {
        if !scenarios.join(&name).join("about.json").exists() {
            continue;
        }
        let out = bench.join(&name);
        if !out.join("recording").exists() {
            continue;
        }
        let _about: About = scenario::read(&scenarios.join(&name).join("about.json"))?;
        let recording = Recording::open(&recording_of(&out))?;
        for (data, question) in recording.takes() {
            let (take, clip) = recording.take(&data, &question)?;
            let Some(asks) = take.sentences.iter().find(|sentence| sentence.asks) else {
                continue;
            };
            let effects = screen_kernel::replay::run(&clip, params, &|name| recording.frame(name))
                .map_err(|error| error.to_string())?;
            point.questions += 1;
            let mut here = 0;
            // A picture of a screen already on the timeline carries no bytes of its own, but the same bytes go
            // to the model all the same: the request takes them from the screen it names. Count them once here
            // too, or every parameter looks to cost the same.
            let mut held: BTreeMap<u32, usize> = BTreeMap::new();
            for effect in &effects {
                match effect {
                    Effect::Keep(one) => {
                        kept += 1;
                        held.insert(one.shot.id.0, one.picture.len());
                    }
                    Effect::Entry(entry) if entry.sentence.to.0 == asks.to => {
                        here = entry.pictures.len();
                        pictures += here;
                        bytes += carried(&entry.pictures, &held);
                    }
                    _ => {}
                }
            }
            if here == 0 {
                point.without += 1;
            }
        }
    }
    point.pictures = mean(pictures, point.questions);
    point.bytes = mean(bytes, point.questions);
    point.kept = mean(kept, point.questions);
    Ok(point)
}

/// The head of the table every sweep writes.
const HEAD: &str = "| 取值 | 每题图数 | 每题图的字节 | 每题留屏 | 一张图都没有的题 |\n| --- | --- | --- | --- | --- |\n";

/// Sweeps one knob over several settings and writes the curve.
///
/// # Errors
///
/// When a recording cannot be read, or the curve cannot be written.
pub fn sweep(
    scenarios: &Path,
    bench: &Path,
    knob: Knob,
    values: &[u64],
    into: &Path,
) -> Result<String, String> {
    let mut points = Vec::new();
    for value in values {
        points.push(at(scenarios, bench, knob, *value)?);
    }
    let mut page = format!(
        "# 扫一个参数：`{}`\n\n第 0 阶，只回放内核，不问模型。每一行是一个取值；题目实例 {} 个，内核 {}。\n\n{HEAD}",
        knob.name(),
        points.first().map_or(0, |point| point.questions),
        screen_kernel::VERSION,
    );
    for point in &points {
        let _ = writeln!(
            page,
            "| {} | {:.2} | {:.0} | {:.2} | {} |",
            point.at, point.pictures, point.bytes, point.kept, point.without
        );
    }
    fs::create_dir_all(into).map_err(|error| format!("{}: {error}", into.display()))?;
    // One file a knob: five sweeps that all write `sweep.md` leave one reading and four lost ones.
    fs::write(into.join(format!("sweep-{}.md", knob.name())), &page)
        .map_err(|error| error.to_string())?;
    let json = serde_json::to_string_pretty(&points).map_err(|error| error.to_string())?;
    fs::write(into.join(format!("sweep-{}.json", knob.name())), json)
        .map_err(|error| error.to_string())?;
    Ok(page)
}
