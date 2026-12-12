//! The numbers the kernel is tuned by. Every one is for the benchmark to set, not taste: until it has run, the
//! presets hold first guesses.

use crate::{change::Grid, dwell::Resting, encode::Encoding, ladder::Ladder};

/// The parameters of a kernel.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Params {
    /// The grid two frames are compared by.
    pub grid: Grid,
    /// From how many thousandths of the cells a change counts as a change of the screen. Below it, the frame is
    /// the same screen: a caret that blinked, a clock that ticked.
    pub small_per_mille: u32,
    /// From how many thousandths of the cells a change counts as another screen.
    pub big_per_mille: u32,
    /// How long a screen that moved shows the same frame before it is kept, in milliseconds.
    pub settle_ms: u64,
    /// What counts as the pointer resting.
    pub resting: Resting,
    /// How long before the first word of a sentence its window of time starts, in milliseconds.
    pub lead_ms: u64,
    /// The longer side of a kept or shown picture, in pixels.
    pub long_edge: u32,
    /// How a kept or shown picture is encoded.
    pub encoding: Encoding,
    /// The side of the square cut around a rest of the pointer for a close-up, in pixels of the frame.
    pub close_up: u32,
    /// How many pictures one entry carries at most.
    pub max_pictures: usize,
    /// How many of the screens a window showed before a sentence its entry carries, besides those it showed
    /// during it. They answer a question about what was on the screen a moment ago without a tool being called.
    pub earlier: usize,
    /// Which level each row of the table gives.
    pub ladder: Ladder,
}

impl Params {
    /// The lean preset: pictures only where the screen or the pointer says the sentence is about the screen.
    pub const LEAN: Self = Self {
        grid: Grid { cols: 32, rows: 20 },
        small_per_mille: 20,
        big_per_mille: 250,
        settle_ms: 700,
        resting: Resting {
            radius: 200,
            min_ms: 350,
        },
        lead_ms: 300,
        long_edge: 960,
        encoding: Encoding::Jpeg { quality: 82 },
        close_up: 512,
        max_pictures: 4,
        earlier: 0,
        ladder: Ladder::LEAN,
    };

    /// The full preset: the lean one, with pictures for every sentence, at the size small text reads at.
    pub const FULL: Self = Self {
        ladder: Ladder::FULL,
        long_edge: 1280,
        ..Self::LEAN
    };

    /// The prime preset: the full one, and with every sentence the two screens shown before it.
    pub const PRIME: Self = Self {
        earlier: 2,
        max_pictures: 6,
        ..Self::FULL
    };
}

impl Default for Params {
    fn default() -> Self {
        Self::LEAN
    }
}
