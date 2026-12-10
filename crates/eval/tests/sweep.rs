//! The knobs a sweep can turn, by the names it takes.

use screen_eval::sweep::Knob;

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
