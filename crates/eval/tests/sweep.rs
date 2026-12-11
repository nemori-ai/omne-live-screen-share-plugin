//! The knobs a sweep can turn, by the names it takes.

use std::collections::BTreeMap;

use screen_eval::sweep::{self, Knob};
use screen_kernel::{
    kernel::{Picture, PictureKind},
    units::{ShotId, StreamId},
};

#[test]
fn every_name_it_offers_is_a_knob_it_knows() {
    for name in Knob::NAMES {
        assert!(
            Knob::named(name).is_some(),
            "{name} is offered but not known"
        );
    }
    assert_eq!(Knob::NAMES.len(), 5);
}

#[test]
fn a_name_it_does_not_know_is_no_knob() {
    for name in ["", "long edge", "LONG-EDGE", "grid", "settle"] {
        assert!(Knob::named(name).is_none(), "{name:?} should be no knob");
    }
}

#[test]
fn each_name_is_its_own_knob() {
    let mut seen = Vec::new();
    for name in Knob::NAMES {
        let knob = Knob::named(name).expect("a name it offers");
        assert!(
            !seen.contains(&knob),
            "{name} is the same knob as one before it"
        );
        seen.push(knob);
    }
}

/// A picture of one kept screen, with its own bytes or without.
fn picture(shot: u32, bytes: Option<usize>) -> Picture {
    Picture {
        stream: StreamId(1),
        shot: ShotId(shot),
        kind: PictureKind::Whole,
        bytes: bytes.map(|many| vec![0; many]),
    }
}

#[test]
fn a_picture_carrying_its_own_bytes_counts_them() {
    let held = BTreeMap::new();
    assert_eq!(sweep::carried(&[picture(1, Some(900))], &held), 900);
}

#[test]
fn a_picture_of_a_screen_on_the_timeline_counts_that_screens_bytes() {
    // The same bytes go to the model: the request takes them from the screen the picture names.
    let held = BTreeMap::from([(7, 1200), (8, 400)]);
    assert_eq!(sweep::carried(&[picture(7, None)], &held), 1200);
    assert_eq!(
        sweep::carried(
            &[picture(7, None), picture(8, None), picture(9, Some(5))],
            &held
        ),
        1605
    );
}

#[test]
fn a_picture_of_a_screen_nothing_holds_counts_nothing() {
    assert_eq!(sweep::carried(&[picture(3, None)], &BTreeMap::new()), 0);
}
