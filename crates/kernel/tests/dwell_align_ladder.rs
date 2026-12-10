//! Where the pointer rested, which screens a sentence was said about, and table two.

use screen_kernel::{
    align::{self, Shot},
    dwell::{Dwell, Dwells, Resting, Sample},
    ladder::{self, Facts, Ladder, Level, Row},
    pick::Keep,
    units::{Ms, Place, ShotId, Span},
};

const RESTING: Resting = Resting {
    radius: 200,
    min_ms: 400,
};

fn at(ms: u64, x: u16, y: u16) -> Sample {
    Sample {
        at: Ms(ms),
        place: Some(Place::new(x, y)),
    }
}
fn away(ms: u64) -> Sample {
    Sample {
        at: Ms(ms),
        place: None,
    }
}
fn all(dwells: &Dwells) -> Vec<Dwell> {
    dwells.within(Span {
        from: Ms(0),
        to: Ms(u64::MAX),
    })
}
fn fed(samples: &[Sample]) -> Dwells {
    let mut dwells = Dwells::new(RESTING);
    dwells.shaped(1000, 1000);
    for sample in samples {
        dwells.push(*sample);
    }
    dwells
}

#[test]
fn a_pointer_that_stays_near_one_spot_long_enough_rested_there_at_the_mean_of_its_readings() {
    let dwells = fed(&[
        at(0, 5000, 5000),
        at(100, 5100, 5000),
        at(200, 5000, 5100),
        at(400, 5100, 5100),
        away(500),
    ]);
    assert_eq!(
        all(&dwells),
        [Dwell {
            span: Span {
                from: Ms(0),
                to: Ms(400)
            },
            place: Place::new(5050, 5050)
        }]
    );
}

#[test]
fn the_place_rested_at_is_the_mean_of_the_readings_rounded_to_the_nearest() {
    // Three readings at 10, 11 and 11: the mean is 10.67, which is 11 rounded to the nearest, not 10.
    let dwells = fed(&[at(0, 10, 10), at(200, 11, 11), at(400, 11, 11)]);
    let [only] = all(&dwells)[..] else {
        panic!("one rest, not {:?}", all(&dwells))
    };
    assert_eq!(only.place, Place::new(11, 11), "the mean of 10, 11 and 11");
    // Two readings at 10 and 11: the mean is 10.5, which rounds up, away from zero.
    let two = fed(&[at(0, 10, 10), at(400, 11, 11)]);
    let [half] = all(&two)[..] else {
        panic!("one rest, not {:?}", all(&two))
    };
    assert_eq!(half.place, Place::new(11, 11), "a half rounds up");
    // One reading alone is its own mean: nothing is added to it.
    let one = fed(&[at(0, 7, 9), at(400, 7, 9)]);
    let [alone] = all(&one)[..] else {
        panic!("one rest, not {:?}", all(&one))
    };
    assert_eq!(
        alone.place,
        Place::new(7, 9),
        "two readings of the same place are that place"
    );
}

#[test]
fn a_run_shorter_than_the_least_time_is_no_rest() {
    assert_eq!(
        all(&fed(&[at(0, 5000, 5000), at(399, 5000, 5000), away(500)])),
        []
    );
    assert_eq!(
        all(&fed(&[at(0, 5000, 5000), at(400, 5000, 5000), away(500)])).len(),
        1
    );
}

#[test]
fn a_pointer_passing_through_rests_nowhere() {
    let passing: Vec<Sample> = (0_u16..20)
        .map(|step| at(u64::from(step) * 100, 1000 + step * 300, 5000))
        .collect();
    assert_eq!(all(&fed(&passing)), []);
}

#[test]
fn a_reading_outside_the_radius_ends_the_run_and_starts_another() {
    // The radius is 200 of 10000 of the longer side: 201 away from the first reading is outside.
    let dwells = fed(&[
        at(0, 5000, 5000),
        at(500, 5200, 5000),
        at(600, 5201, 5000),
        at(1100, 5201, 5000),
        away(1200),
    ]);
    assert_eq!(
        all(&dwells),
        [
            Dwell {
                span: Span {
                    from: Ms(0),
                    to: Ms(500)
                },
                place: Place::new(5100, 5000)
            },
            Dwell {
                span: Span {
                    from: Ms(600),
                    to: Ms(1100)
                },
                place: Place::new(5201, 5000)
            },
        ]
    );
}

#[test]
fn the_radius_is_the_same_distance_across_and_down_in_a_window_that_is_not_square() {
    // A window twice as wide as tall: 300 down is as far as 150 across, so it is inside the radius of 200 across.
    let mut wide = Dwells::new(RESTING);
    wide.shaped(2000, 1000);
    for sample in [at(0, 5000, 5000), at(500, 5000, 5300), away(600)] {
        wide.push(sample);
    }
    assert_eq!(all(&wide).len(), 1);
    assert_eq!(
        all(&fed(&[at(0, 5000, 5000), at(500, 5000, 5300), away(600)])),
        []
    );
}

#[test]
fn the_run_still_going_counts_and_a_window_of_time_takes_only_what_it_touches() {
    let mut dwells = fed(&[
        at(0, 1000, 1000),
        at(500, 1000, 1000),
        away(600),
        at(2000, 8000, 8000),
        at(2600, 8000, 8000),
    ]);
    assert_eq!(
        all(&dwells).len(),
        2,
        "the second run has no end yet and counts as far as it goes"
    );
    let early = dwells.within(Span {
        from: Ms(400),
        to: Ms(1500),
    });
    assert_eq!(early.len(), 1);
    assert_eq!(early[0].place, Place::new(1000, 1000));
    assert_eq!(
        dwells.within(Span {
            from: Ms(501),
            to: Ms(1999)
        }),
        []
    );
    dwells.forget_before(Ms(501));
    assert_eq!(all(&dwells).len(), 1, "what ended before is forgotten");
}

fn shot(id: u32, since: u64) -> Shot {
    Shot {
        id: ShotId(id),
        since: Ms(since),
        kept_at: Ms(since + 700),
        why: Keep::First,
    }
}
fn ids(shots: &[Shot]) -> Vec<u32> {
    shots.iter().map(|shot| shot.id.0).collect()
}

#[test]
fn the_window_of_a_sentence_starts_a_little_before_its_first_word() {
    let sentence = Span {
        from: Ms(5000),
        to: Ms(7000),
    };
    assert_eq!(
        align::window(sentence, 300),
        Span {
            from: Ms(4700),
            to: Ms(7000)
        }
    );
    assert_eq!(
        align::window(
            Span {
                from: Ms(100),
                to: Ms(200)
            },
            300
        )
        .from,
        Ms(0)
    );
}

#[test]
fn a_sentence_is_about_every_screen_the_window_showed_while_it_was_said() {
    let shots = [shot(1, 0), shot(2, 3000), shot(3, 6000), shot(4, 9000)];
    let said = |from, to| {
        ids(&align::shots_in(
            &shots,
            Span {
                from: Ms(from),
                to: Ms(to),
            },
        ))
    };
    assert_eq!(
        said(3500, 5000),
        [2],
        "one screen was up for the whole sentence"
    );
    assert_eq!(
        said(2500, 6500),
        [1, 2, 3],
        "the screen at its first word, and each that replaced it"
    );
    assert_eq!(
        said(6000, 6000),
        [3],
        "a screen is shown from the moment it appears"
    );
    assert_eq!(
        said(5999, 5999),
        [2],
        "and until the moment before the next"
    );
    assert_eq!(said(20_000, 21_000), [4], "the newest is still shown");
    assert_eq!(said(0, 100_000), [1, 2, 3, 4]);
    assert_eq!(
        ids(&align::shots_in(
            &[],
            Span {
                from: Ms(0),
                to: Ms(1)
            }
        )),
        [0_u32; 0]
    );
    let before_any = align::shots_in(
        &[shot(1, 500)],
        Span {
            from: Ms(0),
            to: Ms(400),
        },
    );
    assert_eq!(
        ids(&before_any),
        [0_u32; 0],
        "a sentence that ended before the first screen is about none"
    );
}

const SEEN: Facts = Facts {
    open: 1,
    blind: 0,
    new_screen: false,
    rested: false,
    changed: false,
};

#[test]
fn table_two_each_row_is_the_first_that_holds() {
    let rows = [
        (
            Facts {
                open: 0,
                new_screen: true,
                rested: true,
                changed: true,
                ..SEEN
            },
            Row::NotWatching,
        ),
        (
            Facts {
                open: 2,
                blind: 2,
                new_screen: true,
                rested: true,
                changed: true,
            },
            Row::AllBlind,
        ),
        (
            Facts {
                open: 2,
                blind: 1,
                new_screen: true,
                rested: true,
                changed: true,
            },
            Row::NewScreen,
        ),
        (
            Facts {
                rested: true,
                changed: true,
                ..SEEN
            },
            Row::Rested,
        ),
        (
            Facts {
                changed: true,
                ..SEEN
            },
            Row::Changed,
        ),
        (SEEN, Row::Still),
    ];
    for (facts, row) in rows {
        assert_eq!(ladder::row(facts), row, "{facts:?}");
    }
}

#[test]
fn table_two_each_cell_of_lean_and_full() {
    let cells = [
        (Row::NotWatching, Level::Nothing, Level::Nothing),
        (Row::AllBlind, Level::Words, Level::Words),
        (Row::NewScreen, Level::Pictures, Level::Pictures),
        (Row::Rested, Level::Pictures, Level::Pictures),
        (Row::Changed, Level::Pictures, Level::Pictures),
        (Row::Still, Level::Words, Level::Pictures),
    ];
    for (row, lean, full) in cells {
        assert_eq!(ladder::level(row, Ladder::LEAN), lean, "lean {row:?}");
        assert_eq!(ladder::level(row, Ladder::FULL), full, "full {row:?}");
    }
}

#[test]
fn the_ladder_of_words_alone_never_gives_a_picture_and_the_fixed_rows_stay_fixed() {
    for row in [
        Row::NewScreen,
        Row::Rested,
        Row::Changed,
        Row::Still,
        Row::AllBlind,
    ] {
        assert_eq!(
            ladder::level(row, Ladder::WORDS_ONLY),
            Level::Words,
            "{row:?}"
        );
    }
    assert_eq!(
        ladder::level(Row::NotWatching, Ladder::WORDS_ONLY),
        Level::Nothing
    );
}
