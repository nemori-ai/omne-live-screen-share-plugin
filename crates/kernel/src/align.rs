//! Which kept screens and which rests of the pointer a sentence was said about.

use crate::{
    pick::Keep,
    units::{Ms, ShotId, Span},
};

/// A kept screen, as the alignment knows it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Shot {
    /// Its number.
    pub id: ShotId,
    /// Since when the window showed it: for a screen that settled, when it stopped changing, not when it was kept.
    pub since: Ms,
    /// When it was kept.
    pub kept_at: Ms,
    /// Why it was kept.
    pub why: Keep,
}

/// The stretch of time a sentence is aligned with: the sentence itself, and a little before it.
///
/// People point first and speak after, so the screen and the pointer from just before the first word belong to
/// the sentence too.
#[must_use]
pub fn window(sentence: Span, lead_ms: u64) -> Span {
    Span {
        from: sentence.from.minus(lead_ms),
        to: sentence.to,
    }
}

/// The kept screens the window of a stream showed at some moment of a stretch of time, oldest first.
///
/// A screen is shown from its `since` until the next kept screen's `since`; the newest is still shown. `shots`
/// are in the order they were kept.
#[must_use]
pub fn shots_in(shots: &[Shot], window: Span) -> Vec<Shot> {
    shots
        .iter()
        .enumerate()
        .filter(|(at, shot)| {
            let replaced = shots.get(at + 1).map(|next| next.since);
            shot.since <= window.to && replaced.is_none_or(|next| next > window.from)
        })
        .map(|(_, shot)| *shot)
        .collect()
}

/// The screens kept just before those a sentence was said about, at most `many`, oldest first.
///
/// `during` are the screens of the sentence, as `shots_in` gives them. A sentence with no screen has none before
/// it either: there is nothing to say they come before.
#[must_use]
pub fn shots_before(shots: &[Shot], during: &[Shot], many: usize) -> Vec<Shot> {
    let Some(first) = during.first() else {
        return Vec::new();
    };
    let at = shots
        .iter()
        .position(|shot| shot.id == first.id)
        .unwrap_or(0);
    shots[at.saturating_sub(many)..at].to_vec()
}
