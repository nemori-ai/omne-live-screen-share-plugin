//! The words of a kept screen and of an entry: what whoever reads them is told, and nothing they must guess.

use std::fmt::Write as _;

use crate::{
    align::Shot,
    dwell::Dwell,
    pick::{Blind, Keep, Moved},
    units::{Ms, ShotId, Span, seconds},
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

/// Compact summary of an unattached earlier screen on the call's timeline, so the agent can fetch it directly by
/// screen number without an extra `history` / `screen_timeline` round-trip.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct TimelineHint {
    pub(crate) shot: ShotId,
    pub(crate) why: Keep,
    pub(crate) since: Ms,
    pub(crate) until: Ms,
    pub(crate) had_pointer: bool,
}

/// Recorded pointer rests on an unattached earlier screen, in pixels of its scaled timeline picture.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct UnpicturedPointer {
    pub(crate) shot: ShotId,
    pub(crate) size: (u32, u32),
    pub(crate) rests: Vec<(Span, (u32, u32))>,
}

/// What one window contributes to an entry.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Part {
    pub(crate) label: String,
    /// Why it cannot be seen now; none when it can.
    pub(crate) unseen: Option<&'static str>,
    /// The screens it showed before the sentence that go with it, then those it showed during it; oldest first.
    pub(crate) shots: Vec<Shot>,
    /// True replacement timestamp of each entry in `shots` on the stream's full timeline (`None` when still current).
    pub(crate) shot_until: Vec<Option<Ms>>,
    /// How many of them it showed before the sentence.
    pub(crate) earlier: usize,
    /// How many of the last of those screens go as pictures.
    pub(crate) pictured: usize,
    /// Where the pointer rested on the newest screen, oldest first; at most what a picture marks.
    pub(crate) rings: Vec<Dwell>,
    /// Where the pointer rested on attached earlier screens (oldest shot first), whose rings are drawn on them.
    pub(crate) earlier_rings: Vec<(ShotId, Vec<Dwell>)>,
    /// Earlier screens not attached as pictures here on which the pointer rested, with pixel coordinates.
    pub(crate) unpictured_pointers: Vec<UnpicturedPointer>,
    /// Compact index of recent unattached earlier screens on the timeline, oldest first.
    pub(crate) timeline_hints: Vec<TimelineHint>,
    /// Picture sizes `(width, height)` of the attached screens when known, for pixel pointing.
    pub(crate) picture_sizes: Vec<(ShotId, (u32, u32))>,
    /// Whether the rings are drawn on a picture.
    pub(crate) marked: bool,
    /// Whether a separate native-resolution close-up is attached after the pictures.
    pub(crate) has_close_up: bool,
    /// Whether the screen changed during the sentence.
    pub(crate) changed: bool,
}

impl Part {
    /// How many pictures this part carries.
    pub(crate) fn pictures(&self) -> usize {
        self.pictured + usize::from(self.has_close_up && self.pictured > 0)
    }
}

/// How a rest of the pointer is named: by the ring drawn at it, or by where it is when no picture shows it.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Named {
    ByRing,
    ByPlace,
}

fn rests(out: &mut String, part: &Part, sentence: Span, named: Named) {
    let total = part.rings.len();
    for (number, ring) in (1..).zip(&part.rings) {
        let name = match named {
            Named::ByRing => format!("ring {number}"),
            Named::ByPlace => format!("a place {}", ring.place),
        };
        let lead = if total > 1 && number == total {
            "  then the pointer moved and rested at"
        } else {
            "  the pointer rested at"
        };
        let tail = if total > 1 && number == total {
            " (latest pointer position)"
        } else {
            ""
        };
        writeln!(
            out,
            "{lead} {name} from {} to {}{tail}",
            offset(ring.span.from, sentence),
            offset(ring.span.to, sentence)
        )
        .expect("writing to a string cannot fail");
    }
}

fn earlier_ring_lines(out: &mut String, part: &Part, sentence: Span) {
    for (shot_id, rings) in &part.earlier_rings {
        for (number, ring) in (1..).zip(rings) {
            writeln!(
                out,
                "  on screen #{}, the pointer rested at ring {number} from {} to {}",
                shot_id.0,
                offset(ring.span.from, sentence),
                offset(ring.span.to, sentence)
            )
            .expect("writing to a string cannot fail");
        }
    }
}

fn unpictured_rests(out: &mut String, part: &Part, sentence: Span) {
    for item in &part.unpictured_pointers {
        for (span, (px, py)) in &item.rests {
            writeln!(
                out,
                "  earlier pointer on screen #{} ({}×{}): pixel ({px}, {py}) from {} to {}",
                item.shot.0,
                item.size.0,
                item.size.1,
                offset(span.from, sentence),
                offset(span.to, sentence)
            )
            .expect("writing to a string cannot fail");
        }
    }
    if !part.timeline_hints.is_empty() {
        let items: Vec<String> = part
            .timeline_hints
            .iter()
            .map(|hint| {
                let ptr = if hint.had_pointer { ", pointer" } else { "" };
                format!(
                    "#{} ({}–{}, {}{ptr})",
                    hint.shot.0,
                    seconds(hint.since.0),
                    seconds(hint.until.0),
                    kept_as(hint.why)
                )
            })
            .collect();
        writeln!(
            out,
            "  timeline screens not attached above (fetch directly by number if needed): {}",
            items.join(", ")
        )
        .expect("writing to a string cannot fail");
    }
}

fn size_note(part: &Part, shot: ShotId) -> String {
    part.picture_sizes
        .iter()
        .find(|(id, _)| *id == shot)
        .map_or_else(String::new, |(_, (w, h))| format!(", {w}×{h} px"))
}

fn pictured_lines(
    out: &mut String,
    part: &Part,
    newest: ShotId,
    sentence: Span,
    first_picture: usize,
) {
    let from = part.shots.len() - part.pictured;
    for (at, (number, shot)) in (from..).zip((first_picture..).zip(&part.shots[from..])) {
        let has_earlier_rings = part
            .earlier_rings
            .iter()
            .any(|(id, rings)| *id == shot.id && !rings.is_empty());
        let has_rings = if (shot.id == newest && part.marked) || has_earlier_rings {
            ", rings drawn on it"
        } else {
            ""
        };
        // A screen from before the sentence is said to be one, with when it was replaced: it is not what the
        // window shows now.
        let shown = match part.shot_until.get(at).copied().flatten() {
            Some(until) if at < part.earlier => format!(
                "an earlier screen, shown from {} to {}",
                offset(shot.since, sentence),
                offset(until, sentence)
            ),
            _ => format!("shown since {}", offset(shot.since, sentence)),
        };
        writeln!(
            out,
            "  picture {number}: screen #{} ({}){}, {shown}{has_rings}",
            shot.id.0,
            kept_as(shot.why),
            size_note(part, shot.id),
        )
        .expect("writing to a string cannot fail");
    }
    if part.has_close_up {
        writeln!(
            out,
            "  picture {}: close-up of screen #{} around ring {}",
            first_picture + part.pictured,
            newest.0,
            part.rings.len()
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
        let app_label = part
            .label
            .split_once(" · ")
            .map_or(part.label.as_str(), |(app, _)| app);
        let line = format!(
            "Window \"{app_label}\" cannot be seen now: {why}. Do not answer from what it showed before or fetch old screens from the timeline as if they were shown now.",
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
        unpictured_rests(out, part, sentence);
        return;
    }
    write(out, format!("Window \"{}\":", part.label));
    pictured_lines(out, part, newest.id, sentence, first_picture);
    earlier_ring_lines(out, part, sentence);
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
    unpictured_rests(out, part, sentence);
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
