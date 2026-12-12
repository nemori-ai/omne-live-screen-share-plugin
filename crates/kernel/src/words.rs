//! The words of a kept screen and of an entry: what whoever reads them is told, and nothing they must guess.

use std::fmt::Write as _;

use crate::{
    align::Shot,
    dwell::Dwell,
    pick::{Blind, Keep, Moved},
    units::{Ms, Span, seconds},
};

/// What a kept screen is, in a few words.
fn kept_as(why: Keep) -> &'static str {
    match why {
        Keep::First => "first screen",
        Keep::Settled(Moved::NewScreen) => "new screen",
        Keep::Settled(Moved::Changed) => "part of the screen changed",
        Keep::SeenAgain => "visible again",
        Keep::StillMoving => "still changing when the sentence ended",
        Keep::Refreshed => "a small change",
    }
}

/// Why a window cannot be seen, in a few words.
pub(crate) fn blind_as(why: Option<Blind>) -> &'static str {
    match why {
        Some(Blind::Paused) => "watching is paused",
        Some(Blind::Ended) => "watching has ended",
        Some(Blind::Failed) => "the last frame could not be taken",
        None => "no frame has come yet",
    }
}

/// The line the timeline holds for one kept screen.
pub(crate) fn kept_line(label: &str, shot: Shot) -> String {
    format!(
        "{} window \"{label}\" screen #{}: {}",
        seconds(shot.since.0),
        shot.id.0,
        kept_as(shot.why)
    )
}

/// A time as an offset into a sentence: `+1.2s`, or `0.3s before` when it is ahead of the first word.
fn offset(at: Ms, sentence: Span) -> String {
    if at >= sentence.from {
        format!("+{}", seconds(at.since(sentence.from)))
    } else {
        format!("{} before", seconds(sentence.from.since(at)))
    }
}

/// What one window contributes to an entry.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Part {
    pub(crate) label: String,
    /// Why it cannot be seen now; none when it can.
    pub(crate) unseen: Option<&'static str>,
    /// The screens it showed before the sentence that go with it, then those it showed during it; oldest first.
    pub(crate) shots: Vec<Shot>,
    /// How many of them it showed before the sentence.
    pub(crate) earlier: usize,
    /// How many of the last of those screens go as pictures.
    pub(crate) pictured: usize,
    /// Where the pointer rested on the newest screen, oldest first; at most what a picture marks.
    pub(crate) rings: Vec<Dwell>,
    /// Whether the rings are drawn on a picture, with a close-up of the newest after it.
    pub(crate) marked: bool,
    /// Whether the screen changed during the sentence.
    pub(crate) changed: bool,
}

impl Part {
    /// How many pictures this part carries.
    pub(crate) fn pictures(&self) -> usize {
        self.pictured + usize::from(self.marked && self.pictured > 0)
    }
}

/// How a rest of the pointer is named: by the ring drawn at it, or by where it is when no picture shows it.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Named {
    ByRing,
    ByPlace,
}

fn rests(out: &mut String, part: &Part, sentence: Span, named: Named) {
    for (number, ring) in (1..).zip(&part.rings) {
        let name = match named {
            Named::ByRing => format!("ring {number}"),
            Named::ByPlace => format!("a place {}", ring.place),
        };
        writeln!(
            out,
            "  the pointer rested at {name} from {} to {}",
            offset(ring.span.from, sentence),
            offset(ring.span.to, sentence)
        )
        .expect("writing to a string cannot fail");
    }
}

/// Writes the lines of one window; `first_picture` is the number its first picture has in the entry.
fn part_lines(out: &mut String, part: &Part, sentence: Span, first_picture: usize) {
    let write = |out: &mut String, line: String| {
        writeln!(out, "{line}").expect("writing to a string cannot fail");
    };
    if let Some(why) = part.unseen {
        let line = format!(
            "Window \"{}\" cannot be seen now: {why}. Do not answer from what it showed before.",
            part.label
        );
        write(out, line);
        return;
    }
    let Some(newest) = part.shots.last() else {
        write(
            out,
            format!("Window \"{}\": no screen is kept yet.", part.label),
        );
        return;
    };
    if part.pictured == 0 {
        let state = if part.changed {
            "changed during this sentence"
        } else {
            "is unchanged"
        };
        write(
            out,
            format!(
                "Window \"{}\": screen #{} {state}. No picture is attached.",
                part.label, newest.id.0
            ),
        );
        rests(out, part, sentence, Named::ByPlace);
        return;
    }
    write(out, format!("Window \"{}\":", part.label));
    let from = part.shots.len() - part.pictured;
    for (at, (number, shot)) in (from..).zip((first_picture..).zip(&part.shots[from..])) {
        let newest_too = if shot.id == newest.id && part.marked {
            ", rings drawn on it"
        } else {
            ""
        };
        // A screen from before the sentence is said to be one, with when it was replaced: it is not what the
        // window shows now.
        let shown = match part.shots.get(at + 1) {
            Some(next) if at < part.earlier => format!(
                "an earlier screen, shown from {} to {}",
                offset(shot.since, sentence),
                offset(next.since, sentence)
            ),
            _ => format!("shown since {}", offset(shot.since, sentence)),
        };
        write(
            out,
            format!(
                "  picture {number}: screen #{} ({}), {shown}{newest_too}",
                shot.id.0,
                kept_as(shot.why)
            ),
        );
    }
    if part.marked {
        write(
            out,
            format!(
                "  picture {}: close-up of screen #{} around ring {}",
                first_picture + part.pictured,
                newest.id.0,
                part.rings.len()
            ),
        );
    }
    rests(
        out,
        part,
        sentence,
        if part.marked {
            Named::ByRing
        } else {
            Named::ByPlace
        },
    );
}

/// The words of an entry for the windows watched, in their order.
///
/// One window alone is written exactly as it is among several, without the line that counts them.
pub(crate) fn entry_text(parts: &[Part], sentence: Span) -> String {
    let mut out = format!(
        "[screen] While this was said ({} to {} on the call clock):\n",
        seconds(sentence.from.0),
        seconds(sentence.to.0)
    );
    if parts.len() > 1 {
        writeln!(out, "{} windows are watched.", parts.len())
            .expect("writing to a string cannot fail");
    }
    let mut next_picture = 1;
    for part in parts {
        part_lines(&mut out, part, sentence, next_picture);
        next_picture += part.pictures();
    }
    out
}
