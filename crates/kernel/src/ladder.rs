//! How much is made ready for one sentence: nothing, a line of words, or pictures.

/// What a sentence's entry carries.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
#[non_exhaustive]
pub enum Level {
    /// No entry.
    Nothing,
    /// One line of words.
    Words,
    /// Pictures, with the words that say what each is.
    Pictures,
}

/// What is known of the watched windows when a sentence ends.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Default)]
pub struct Facts {
    /// How many streams are open.
    pub open: usize,
    /// How many of them cannot be seen now.
    pub blind: usize,
    /// A window shows a screen no picture of which has gone with an entry yet.
    pub new_screen: bool,
    /// The pointer rested somewhere during the sentence.
    pub rested: bool,
    /// A window changed during the sentence.
    pub changed: bool,
}

/// The row of the table a sentence falls on: the first that holds, from the top.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[non_exhaustive]
pub enum Row {
    /// No stream is open.
    NotWatching,
    /// Every open stream is blind.
    AllBlind,
    /// A screen not yet shown.
    NewScreen,
    /// The pointer rested.
    Rested,
    /// The screen changed.
    Changed,
    /// Nothing changed and the pointer did not rest.
    Still,
}

/// Which level each row of the table gives. The first two rows are fixed; the rest are what a preset sets.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Ladder {
    /// For a screen not yet shown.
    pub new_screen: Level,
    /// For a sentence the pointer rested in.
    pub rested: Level,
    /// For a sentence the screen changed in.
    pub changed: Level,
    /// For a sentence in which nothing changed and the pointer did not rest.
    pub still: Level,
}

impl Ladder {
    /// Pictures only where the screen or the pointer says the sentence is about the screen.
    pub const LEAN: Self = Self {
        new_screen: Level::Pictures,
        rested: Level::Pictures,
        changed: Level::Pictures,
        still: Level::Words,
    };
    /// Pictures with every sentence said while a window is watched and seen.
    pub const FULL: Self = Self {
        new_screen: Level::Pictures,
        rested: Level::Pictures,
        changed: Level::Pictures,
        still: Level::Pictures,
    };
    /// Words alone, always: whoever reads the entry asks for a picture when it wants one.
    pub const WORDS_ONLY: Self = Self {
        new_screen: Level::Words,
        rested: Level::Words,
        changed: Level::Words,
        still: Level::Words,
    };
}

/// The row a sentence falls on.
#[must_use]
pub fn row(facts: Facts) -> Row {
    if facts.open == 0 {
        Row::NotWatching
    } else if facts.blind >= facts.open {
        Row::AllBlind
    } else if facts.new_screen {
        Row::NewScreen
    } else if facts.rested {
        Row::Rested
    } else if facts.changed {
        Row::Changed
    } else {
        Row::Still
    }
}

/// The level a ladder gives for a row: no entry when nothing is watched, words when nothing can be seen.
#[must_use]
pub fn level(row: Row, ladder: Ladder) -> Level {
    match row {
        Row::NotWatching => Level::Nothing,
        Row::AllBlind => Level::Words,
        Row::NewScreen => ladder.new_screen,
        Row::Rested => ladder.rested,
        Row::Changed => ladder.changed,
        Row::Still => ladder.still,
    }
}
