//! The knobs a sweep can turn, by the names it takes.

use std::{collections::BTreeMap, path::Path};

use screen_eval::sweep::{self, Knob};
use screen_eval::way::Way;
use screen_kernel::{
    kernel::{Picture, PictureKind},
    params::Params,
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
    assert_eq!(Knob::NAMES.len(), 8);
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

#[test]
fn knobs_named_in_one_line_are_all_turned() {
    let turned =
        sweep::turned_by(Params::LEAN, "long-edge=640, max-pictures=2").expect("two knobs");
    assert_eq!(turned.long_edge, 640);
    assert_eq!(turned.max_pictures, 2);
    // Everything not named stays as the preset has it.
    assert_eq!(turned.settle_ms, Params::LEAN.settle_ms);
    assert_eq!(turned.small_per_mille, Params::LEAN.small_per_mille);
}

#[test]
fn turning_nothing_leaves_the_preset_alone() {
    assert_eq!(
        sweep::turned_by(Params::LEAN, "").expect("nothing"),
        Params::LEAN
    );
}

#[test]
fn a_knob_or_a_value_not_understood_is_said_not_ignored() {
    for said in ["grid=4", "long-edge", "long-edge=wide"] {
        assert!(
            sweep::turned_by(Params::LEAN, said).is_err(),
            "{said} should not be understood"
        );
    }
}

#[test]
fn every_knob_is_known_by_the_name_it_gives_itself() {
    for name in Knob::NAMES {
        let knob = Knob::named(name).expect("a name it offers");
        assert_eq!(knob.name(), name, "{name} does not answer its own name");
    }
}

#[test]
fn work_done_under_one_setting_of_the_knobs_is_not_read_as_another() {
    // Nothing on disk says which setting made an answer, so a run with a knob turned must not reuse what the
    // presets wrote: it would carry the right name over the wrong reading.
    let out = Path::new("/bench/design-easy-1");
    let plain = screen_eval::run::answer_of(out, "a", "q", Way::Lean, 1);
    // SAFETY: tests of this file run in one thread each and this one sets it back before it ends.
    unsafe { std::env::set_var("SCREEN_EVAL_KNOBS", "long-edge=640") };
    let turned = screen_eval::run::answer_of(out, "a", "q", Way::Lean, 1);
    // SAFETY: as above, and this puts the environment back as this test found it.
    unsafe { std::env::remove_var("SCREEN_EVAL_KNOBS") };
    assert_ne!(plain, turned);
    assert!(
        turned.to_string_lossy().contains("long-edge-640"),
        "{}",
        turned.display()
    );
}

#[test]
fn the_knob_for_earlier_screens_makes_room_for_them() {
    let turned = Knob::named("earlier")
        .expect("a knob")
        .turned(Params::FULL, 3);
    assert_eq!((turned.earlier, turned.max_pictures), (3, 7));
    let none = Knob::named("earlier")
        .expect("a knob")
        .turned(Params::PRIME, 0);
    assert_eq!(
        (none.earlier, none.max_pictures),
        (0, Params::PRIME.max_pictures)
    );
}
