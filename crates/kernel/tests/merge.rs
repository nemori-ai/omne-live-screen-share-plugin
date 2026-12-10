//! Several windows into one entry, and one window as itself.

use screen_kernel::{
    ladder::{self, Facts, Ladder, Level, Row},
    merge::{Merged, merged},
};

const LADDERS: [Ladder; 3] = [Ladder::LEAN, Ladder::FULL, Ladder::WORDS_ONLY];

/// Every window one can be alone: blind or seen, and each of the three things a sentence may find of it.
fn every_window() -> Vec<Facts> {
    (0..16_u8)
        .map(|bits| Facts {
            open: 1,
            blind: usize::from(bits & 1),
            new_screen: bits & 2 != 0,
            rested: bits & 4 != 0,
            changed: bits & 8 != 0,
        })
        .collect()
}

#[test]
fn one_window_is_itself_whatever_it_is() {
    let mut seen = 0;
    for ladder in LADDERS {
        for window in every_window() {
            let own = ladder::level(ladder::row(window), ladder);
            assert_eq!(
                merged(&[window], ladder, 4),
                Merged {
                    row: ladder::row(window),
                    level: own,
                    each: vec![own],
                    budget: 4,
                },
                "{window:?} under {ladder:?}"
            );
            seen += 1;
        }
    }
    assert_eq!(seen, 48, "every window under every ladder");
}

#[test]
fn no_window_makes_no_entry() {
    assert_eq!(
        merged(&[], Ladder::FULL, 4),
        Merged {
            row: Row::NotWatching,
            level: Level::Nothing,
            each: Vec::new(),
            budget: 0,
        }
    );
}

const SEEN: Facts = Facts {
    open: 1,
    blind: 0,
    new_screen: false,
    rested: false,
    changed: false,
};
const BLIND: Facts = Facts { blind: 1, ..SEEN };

#[test]
fn the_row_is_of_all_the_windows_and_the_level_of_each() {
    let new = Facts {
        new_screen: true,
        ..SEEN
    };
    assert_eq!(
        merged(&[SEEN, new], Ladder::LEAN, 4),
        Merged {
            row: Row::NewScreen,
            level: Level::Pictures,
            each: vec![Level::Words, Level::Pictures],
            budget: 4,
        }
    );
}

#[test]
fn all_are_blind_only_when_each_is() {
    assert_eq!(merged(&[BLIND, BLIND], Ladder::FULL, 4).row, Row::AllBlind);
    let one_seen = merged(&[BLIND, SEEN], Ladder::FULL, 4);
    assert_eq!(one_seen.row, Row::Still);
    assert_eq!(one_seen.each, vec![Level::Words, Level::Pictures]);
}

#[test]
fn the_pictures_are_shared_among_the_windows_that_bring_any() {
    let changed = Facts {
        changed: true,
        ..SEEN
    };
    let shared = |windows: &[Facts], most| merged(windows, Ladder::LEAN, most).budget;
    assert_eq!(shared(&[changed, changed], 4), 2);
    assert_eq!(shared(&[changed, changed, changed], 4), 1);
    assert_eq!(
        shared(&[changed, SEEN, SEEN], 4),
        4,
        "a window with words alone takes none"
    );
    assert_eq!(
        shared(&[changed; 5], 4),
        1,
        "each that brings pictures brings one at the least"
    );
    assert_eq!(
        shared(&[SEEN, SEEN], 4),
        4,
        "none brings pictures: nothing to share"
    );
}
