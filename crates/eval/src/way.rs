//! The five ways of working a question is answered under, and what each shows whoever answers.

use screen_kernel::{
    compose,
    image::Image,
    kernel::{Effect, Entry},
    ladder::Ladder,
    params::Params,
    replay,
    units::{Ms, Span},
};

/// A way of working.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
#[non_exhaustive]
pub enum Way {
    /// Only what the person said.
    Blind,
    /// A line of words for each sentence; whoever answers asks for a picture when it wants one.
    Words,
    /// The lean column of the table.
    Lean,
    /// The full column of the table.
    Full,
    /// The whole window with every sentence, nothing picked.
    Every,
    /// The prime preset: the full column, and with every sentence the screens shown before it.
    Prime,
    /// The lean way with its pictures taken away: not a way anyone would work, but the control for what a picture
    /// was worth. A question the lean way got right and this one gets right too was carried by the words alone.
    LeanText,
}

impl Way {
    /// The five ways anyone would work, in the order a report lists them.
    pub const ALL: [Self; 5] = [
        Self::Blind,
        Self::Words,
        Self::Lean,
        Self::Full,
        Self::Every,
    ];

    /// Those five and the control that holds the lean way's words without its pictures.
    pub const WITH_CONTROL: [Self; 6] = [
        Self::Blind,
        Self::Words,
        Self::Lean,
        Self::Full,
        Self::Every,
        Self::LeanText,
    ];

    /// The ways a run asks and a report lists: the five, the control and the prime preset, unless
    /// `SCREEN_EVAL_WAYS` names fewer, as `blind,lean,full,prime`. A model that is dear to ask is asked only the
    /// ways a decision needs, and its report lists only those.
    ///
    /// # Panics
    ///
    /// When `SCREEN_EVAL_WAYS` names something that is no way: a run that silently asked the others would be
    /// read as a run of the ways it was meant to be.
    #[must_use]
    pub fn asked() -> Vec<Self> {
        let every = [Self::WITH_CONTROL.as_slice(), &[Self::Prime]].concat();
        match std::env::var("SCREEN_EVAL_WAYS") {
            Ok(said) if !said.trim().is_empty() => {
                let named: Vec<Self> = said
                    .split(',')
                    .map(|name| {
                        let name = name.trim();
                        every
                            .iter()
                            .copied()
                            .find(|way| way.name() == name)
                            .unwrap_or_else(|| panic!("SCREEN_EVAL_WAYS: no such way: {name}"))
                    })
                    .collect();
                every
                    .into_iter()
                    .filter(|way| named.contains(way))
                    .collect()
            }
            _ => every,
        }
    }

    /// The asked ways a report sets side by side: all of them but the control.
    #[must_use]
    pub fn listed() -> Vec<Self> {
        Self::asked()
            .into_iter()
            .filter(|way| *way != Self::LeanText)
            .collect()
    }

    /// Its name as a report's tables head their columns.
    #[must_use]
    pub fn title(self) -> &'static str {
        match self {
            Self::Blind => "不看",
            Self::Words => "只给字",
            Self::Lean => "省",
            Self::Full => "准",
            Self::Every => "每句都带图",
            Self::Prime => "精",
            Self::LeanText => "省去掉图",
        }
    }

    /// Its name in files and predictions.
    #[must_use]
    pub fn name(self) -> &'static str {
        match self {
            Self::Blind => "blind",
            Self::Words => "words",
            Self::Lean => "lean",
            Self::Full => "full",
            Self::Every => "every",
            Self::Prime => "prime",
            Self::LeanText => "lean-text",
        }
    }

    fn params(self) -> Option<Params> {
        let base = match self {
            Self::Words => Params {
                ladder: Ladder::WORDS_ONLY,
                long_edge: COMPARED_AT,
                ..Params::LEAN
            },
            Self::Lean | Self::LeanText => Params::LEAN,
            Self::Full => Params::FULL,
            Self::Prime => Params::PRIME,
            Self::Blind | Self::Every => return None,
        };
        Some(turned(base))
    }
}

/// What the environment says the knobs are turned to, read once.
///
/// This is how the second step of the ladder compares one setting against another: the ways keep their own
/// shapes, and every knob named here is turned on all of them. A report says what it was run with.
#[must_use]
pub fn knobs() -> String {
    std::env::var("SCREEN_EVAL_KNOBS").unwrap_or_default()
}

/// The reasoning effort the model is asked with, as `SCREEN_EVAL_EFFORT` names it; empty when the model is left at
/// its own default.
///
/// # Panics
///
/// When it names no effort the gateway knows: a run asked at an effort that is not understood would be read as a
/// run at the one it was meant to be.
#[must_use]
pub fn effort() -> String {
    const EFFORTS: [&str; 7] = ["none", "minimal", "low", "medium", "high", "xhigh", "max"];
    let said = std::env::var("SCREEN_EVAL_EFFORT").unwrap_or_default();
    let said = said.trim();
    assert!(
        said.is_empty() || EFFORTS.contains(&said),
        "SCREEN_EVAL_EFFORT: no such effort: {said}; try {}",
        EFFORTS.join(", ")
    );
    said.to_owned()
}

/// How many entries a hand-over carries, the asking one among them: `carry=2` among the knobs says two, as the
/// plugin's source declares; without it one, which is what a way showed before the carry was replayed.
///
/// # Panics
///
/// When the number is no number or is zero.
#[must_use]
pub fn carried() -> usize {
    knobs()
        .split(',')
        .filter_map(|one| one.trim().strip_prefix("carry="))
        .next_back()
        .map_or(1, |value| {
            let many: usize = value
                .trim()
                .parse()
                .unwrap_or_else(|_| panic!("SCREEN_EVAL_KNOBS: carry is not a number: {value}"));
            assert!(many > 0, "SCREEN_EVAL_KNOBS: carry is at least 1");
            many
        })
}

/// The parameters with the environment's knobs turned.
///
/// # Panics
///
/// When `SCREEN_EVAL_KNOBS` names something that is no knob: a run under a setting that is not understood would
/// quietly report the default's readings under that setting's name.
fn turned(params: Params) -> Params {
    let said = knobs();
    crate::sweep::turned_by(params, &said)
        .unwrap_or_else(|error| panic!("SCREEN_EVAL_KNOBS: {error}"))
}

/// A screen on the timeline of the call.
#[derive(Clone, PartialEq, Eq)]
pub struct Screen {
    /// Its number, as entries and the timeline name it.
    pub number: u32,
    /// The line the timeline holds for it.
    pub line: String,
    /// Its picture.
    pub picture: Vec<u8>,
}

impl std::fmt::Debug for Screen {
    /// Without the bytes of the picture: only how many there are.
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Screen")
            .field("number", &self.number)
            .field("line", &self.line)
            .field("picture", &self.picture.len())
            .finish()
    }
}

/// What one way shows whoever answers the question.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct Shown {
    /// The words of the entry that goes with the question; empty when there is none.
    pub text: String,
    /// Its pictures, in the order the words number them.
    pub pictures: Vec<Vec<u8>>,
    /// The screens it may ask for; empty when this way has no timeline.
    pub timeline: Vec<Screen>,
    /// The entries of the sentences just before, oldest first, that go with this one when it is handed over: the
    /// words of each and its pictures. Empty unless the run carries more than the asking entry.
    pub before: Vec<(String, Vec<Vec<u8>>)>,
}

/// The longer side of the pictures of the two ways that are only compared against, never shipped: words alone
/// with pictures on request, and a picture with every sentence. It is the size they were asked at, kept so the
/// answers on record stay answers to what these ways show; the presets have moved to a larger picture since.
const COMPARED_AT: u32 = 960;

const EVERY_TEXT: &str = "[screen] The watched window as it was when this was said.";
const BLIND_TEXT: &str = "[screen] The watched window could not be seen while this was said. Do not answer from what it showed before.";

/// The frame a clip shows at a time: the newest one named at or before it.
fn frame_at(clip: &str, at: u64) -> Option<&str> {
    clip.lines()
        .filter_map(|line| {
            let mut words = line.strip_prefix("frame ")?.split(' ');
            let (_stream, taken, name) = (words.next()?, words.next()?, words.next()?);
            (taken.parse::<u64>().ok()? <= at).then_some(name)
        })
        .next_back()
}

/// What a way shows for the sentence that asks, given the clip of its take.
///
/// # Errors
///
/// When the clip cannot be replayed, or a frame it names is not held or is no PNG.
pub fn shown(
    way: Way,
    clip: &str,
    frame: &dyn Fn(&str) -> Option<Vec<u8>>,
    asked: Span,
) -> Result<Shown, String> {
    shown_carrying(way, clip, frame, asked, carried())
}

/// What a way shows for the sentence that asks when a hand-over carries `carry` entries, the asking one among
/// them.
///
/// # Errors
///
/// When the clip cannot be replayed, or a frame it names is not held or is no PNG.
pub fn shown_carrying(
    way: Way,
    clip: &str,
    frame: &dyn Fn(&str) -> Option<Vec<u8>>,
    asked: Span,
    carry: usize,
) -> Result<Shown, String> {
    let Some(params) = way.params() else {
        return match way {
            Way::Every => {
                // Nothing was seen during this sentence: this way has no screen to attach, and says so.
                let Some(name) = frame_at(clip, asked.to.0) else {
                    return Ok(Shown {
                        text: BLIND_TEXT.to_owned(),
                        ..Shown::default()
                    });
                };
                let png = frame(name).ok_or_else(|| format!("the frame {name} is not held"))?;
                let image = Image::from_png(&png).map_err(|error| error.to_string())?;
                let lean = Params::LEAN;
                let picture = compose::whole(&image, COMPARED_AT, lean.encoding)
                    .map_err(|error| error.to_string())?;
                Ok(Shown {
                    text: EVERY_TEXT.to_owned(),
                    pictures: vec![picture],
                    ..Shown::default()
                })
            }
            _ => Ok(Shown::default()),
        };
    };
    let effects = replay::run(clip, params, frame).map_err(|error| error.to_string())?;
    let keep_pictures = way != Way::LeanText;
    let mut out = Shown::default();
    let mut entries = Vec::new();
    for effect in effects {
        match effect {
            Effect::Keep(kept) if kept.shot.kept_at <= asked.to => out.timeline.push(Screen {
                number: kept.shot.id.0,
                line: kept.line,
                picture: kept.picture,
            }),
            Effect::Entry(made) if made.sentence.to <= asked.to => entries.push(made),
            _ => {}
        }
    }
    let Some(entry) = entries.pop_if(|made| made.sentence.to == asked.to) else {
        return Ok(out);
    };
    let pictures_of = |entry: Entry, timeline: &[Screen]| -> Result<Vec<Vec<u8>>, String> {
        entry
            .pictures
            .into_iter()
            .map(|picture| match picture.bytes {
                Some(bytes) => Ok(bytes),
                None => timeline
                    .iter()
                    .find(|screen| screen.number == picture.shot.0)
                    .map(|screen| screen.picture.clone())
                    .ok_or_else(|| format!("screen #{} was never kept", picture.shot.0)),
            })
            .collect()
    };
    let earlier = entries.split_off(entries.len().saturating_sub(carry.saturating_sub(1)));
    for made in earlier {
        let text = made.text.clone();
        let pictures = if keep_pictures {
            pictures_of(made, &out.timeline)?
        } else {
            Vec::new()
        };
        out.before.push((text, pictures));
    }
    out.text.clone_from(&entry.text);
    if !keep_pictures || entry.row == screen_kernel::ladder::Row::AllBlind {
        out.timeline.clear();
        if !keep_pictures {
            return Ok(out);
        }
    }
    out.pictures = pictures_of(entry, &out.timeline)?;
    Ok(out)
}

/// The stretch of a sentence, as the kernel names it.
#[must_use]
pub fn span(from: u64, to: u64) -> Span {
    Span::new(Ms(from), Ms(to))
}
