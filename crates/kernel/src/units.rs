//! The small types every part of the kernel speaks in: times, spans, streams and places.

use std::fmt;

/// A time on the clock of the device, in milliseconds. The kernel reads no clock: every time comes in an event.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Default)]
pub struct Ms(pub u64);

impl Ms {
    /// The time `ms` later.
    #[must_use]
    pub fn plus(self, ms: u64) -> Self {
        Self(self.0.saturating_add(ms))
    }

    /// The time `ms` earlier, not before zero.
    #[must_use]
    pub fn minus(self, ms: u64) -> Self {
        Self(self.0.saturating_sub(ms))
    }

    /// How long after `earlier` this is; zero when it is not after.
    #[must_use]
    pub fn since(self, earlier: Self) -> u64 {
        self.0.saturating_sub(earlier.0)
    }
}

/// A stretch of time, both ends included.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Span {
    /// When it starts.
    pub from: Ms,
    /// When it ends; never before `from`.
    pub to: Ms,
}

impl Span {
    /// The stretch between two times, whichever comes first.
    #[must_use]
    pub fn new(a: Ms, b: Ms) -> Self {
        Self {
            from: a.min(b),
            to: a.max(b),
        }
    }

    /// Whether the two stretches share a moment.
    #[must_use]
    pub fn overlaps(self, other: Self) -> bool {
        self.from <= other.to && other.from <= self.to
    }
}

/// One stream: the frames and pointer of one lent window.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct StreamId(pub u32);

/// One kept screen of one stream; numbers go up as screens are kept and are never used twice in a call.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct ShotId(pub u32);

/// One thing the agent asked to be told about; numbers come from whoever set it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct WatchId(pub u32);

/// A place in a window, in ten-thousandths of its width and height from the top left corner.
///
/// Whole numbers, so the same samples give the same answers on every target.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Place {
    /// Ten-thousandths of the width from the left edge, 0 to 10000.
    pub x: u16,
    /// Ten-thousandths of the height from the top edge, 0 to 10000.
    pub y: u16,
}

/// The number a whole side counts as in a [`Place`].
pub const WHOLE: u16 = 10_000;

impl Place {
    /// A place from two ten-thousandths, each held to 0..=10000.
    #[must_use]
    pub fn new(x: u16, y: u16) -> Self {
        Self {
            x: x.min(WHOLE),
            y: y.min(WHOLE),
        }
    }
}

impl fmt::Display for Place {
    /// As percentages of the width and the height, the way a line of text names a place.
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "{}% across, {}% down",
            (self.x + 50) / 100,
            (self.y + 50) / 100
        )
    }
}

/// A time as seconds with one decimal, the way a line of text names it: `12.4s`.
#[must_use]
pub fn seconds(ms: u64) -> String {
    format!("{}.{}s", ms / 1000, (ms % 1000) / 100)
}
