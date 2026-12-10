//! Which screens of one stream are kept: a machine of four states, stepped by each frame.

use crate::units::Ms;

/// Why a frame of a stream could not be taken.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[non_exhaustive]
pub enum Blind {
    /// The person, or the page, paused the lend.
    Paused,
    /// The lend ended: the person took it back, the window closed, or the system withdrew its permission.
    Ended,
    /// This one frame could not be taken; the lend goes on.
    Failed,
}

/// How a frame compares with the frame before it, as the machine reads it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[non_exhaustive]
pub enum Class {
    /// The same, or so nearly that it is no change of the screen: a caret that blinked.
    Same,
    /// Changed a little.
    Small,
    /// Changed so much that it is another screen.
    Big,
}

/// What the screen did while a stream was moving.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[non_exhaustive]
pub enum Moved {
    /// Part of it changed.
    Changed,
    /// It became another screen.
    NewScreen,
}

/// Why a screen is kept.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[non_exhaustive]
pub enum Keep {
    /// It is the first frame of the stream.
    First,
    /// The screen moved and has now stood still for the settling time.
    Settled(Moved),
    /// The stream could not be seen, and can be again.
    SeenAgain,
    /// A sentence ended while the screen was still moving.
    StillMoving,
    /// A sentence ended, and the frame in hand is newer than the screen kept: a change too small to count moved it.
    Refreshed,
}

/// The state of one stream.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[non_exhaustive]
pub enum PickState {
    /// No frame yet.
    Empty,
    /// The screen stands still, and it is kept.
    Steady,
    /// The screen is changing.
    Moving {
        /// When it last changed.
        changed_at: Ms,
        /// What it did since it last stood still.
        moved: Moved,
    },
    /// No frame can be taken.
    Blind {
        /// Why.
        why: Blind,
    },
    /// The stream is over.
    Closed,
}

/// What happens to one stream.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[non_exhaustive]
pub enum PickEvent {
    /// A frame came.
    Frame {
        /// When it was taken.
        at: Ms,
        /// How it compares with the frame before.
        class: Class,
    },
    /// A frame could not be taken.
    Blind {
        /// Why.
        why: Blind,
    },
    /// The stream closed.
    Closed,
}

fn framed(state: PickState, at: Ms, class: Class, settle_ms: u64) -> (PickState, Option<Keep>) {
    match (state, class) {
        (PickState::Empty, _) => (PickState::Steady, Some(Keep::First)),
        (PickState::Blind { .. }, _) => (PickState::Steady, Some(Keep::SeenAgain)),
        (PickState::Steady, Class::Same) | (PickState::Closed, _) => (state, None),
        (PickState::Steady, Class::Small) => (
            PickState::Moving {
                changed_at: at,
                moved: Moved::Changed,
            },
            None,
        ),
        (PickState::Steady | PickState::Moving { .. }, Class::Big) => (
            PickState::Moving {
                changed_at: at,
                moved: Moved::NewScreen,
            },
            None,
        ),
        (PickState::Moving { moved, .. }, Class::Small) => (
            PickState::Moving {
                changed_at: at,
                moved,
            },
            None,
        ),
        (PickState::Moving { changed_at, moved }, Class::Same) => {
            if at.since(changed_at) >= settle_ms {
                (PickState::Steady, Some(Keep::Settled(moved)))
            } else {
                (state, None)
            }
        }
    }
}

/// Steps the machine of one stream: the state after the event, and why the frame of the event is kept, if it is.
///
/// A screen that moved is kept once it has shown the same frame for `settle_ms` since it last changed. A closed
/// stream takes no event.
#[must_use]
pub fn stepped(state: PickState, event: PickEvent, settle_ms: u64) -> (PickState, Option<Keep>) {
    match (state, event) {
        (PickState::Closed, _) | (_, PickEvent::Closed) => (PickState::Closed, None),
        (_, PickEvent::Blind { why }) => (PickState::Blind { why }, None),
        (_, PickEvent::Frame { at, class }) => framed(state, at, class, settle_ms),
    }
}

/// How far the frame in hand is from the screen last kept.
///
/// A screen can move away from the kept one by steps each too small to count: a paragraph typed a letter a frame.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[non_exhaustive]
pub enum Drift {
    /// They are the same.
    None,
    /// They differ by less than a change of the screen.
    Slight,
    /// They differ by a change of the screen.
    Clear,
}

/// Why the frame in hand is kept when a sentence ends, if it is: the state does not change.
#[must_use]
pub fn at_speech_end(state: PickState, drift: Drift) -> Option<Keep> {
    match (state, drift) {
        (PickState::Moving { .. }, _) => Some(Keep::StillMoving),
        (PickState::Steady, Drift::Slight) => Some(Keep::Refreshed),
        (PickState::Steady, Drift::Clear) => Some(Keep::Settled(Moved::Changed)),
        (PickState::Steady, Drift::None)
        | (PickState::Empty | PickState::Blind { .. } | PickState::Closed, _) => None,
    }
}
