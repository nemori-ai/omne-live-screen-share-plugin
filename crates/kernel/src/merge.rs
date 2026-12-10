//! Several windows into one entry: the row the sentence falls on, what each window carries, how many pictures
//! each may bring. The only module that is given more than one window.

use crate::ladder::{self, Facts, Ladder, Level, Row};

/// What a sentence carries: for all the windows together, and for each alone.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Merged {
    /// The row the sentence falls on, all the windows taken together.
    pub row: Row,
    /// What the entry carries: the most any window carries. Nothing when no entry is made.
    pub level: Level,
    /// What each window carries, in the order they were given; empty when no entry is made.
    pub each: Vec<Level>,
    /// How many pictures each window that carries pictures may bring.
    pub budget: usize,
}

/// Merges what a sentence finds of each watched window, each given as the facts of that window alone.
///
/// The first two rows of the table speak of all the windows; from the third on each window is judged by itself.
/// With one window the answer is that window's own row and level, and the whole budget of pictures.
#[must_use]
pub fn merged(windows: &[Facts], ladder: Ladder, max_pictures: usize) -> Merged {
    let whole = Facts {
        open: windows.iter().map(|window| window.open).sum(),
        blind: windows.iter().map(|window| window.blind).sum(),
        new_screen: windows.iter().any(|window| window.new_screen),
        rested: windows.iter().any(|window| window.rested),
        changed: windows.iter().any(|window| window.changed),
    };
    let row = ladder::row(whole);
    if ladder::level(row, ladder) == Level::Nothing {
        return Merged {
            row,
            level: Level::Nothing,
            each: Vec::new(),
            budget: 0,
        };
    }
    let each: Vec<Level> = windows
        .iter()
        .map(|window| ladder::level(ladder::row(*window), ladder))
        .collect();
    // An entry is made, so the window that put the sentence on its row carries words at the least.
    let level = each.iter().copied().max().unwrap_or(Level::Words);
    let with_pictures = each.iter().filter(|own| **own == Level::Pictures).count();
    Merged {
        row,
        level,
        each,
        budget: (max_pictures / with_pictures.max(1)).max(1),
    }
}
