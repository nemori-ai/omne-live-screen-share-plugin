//! Table one: the machine that picks which screens of one stream are kept. One test a cell.

use screen_kernel::{
    pick::{Blind, Class, Drift, Keep, Moved, PickEvent, PickState, at_speech_end, stepped},
    units::Ms,
};

const SETTLE: u64 = 700;
const STEADY: PickState = PickState::Steady;
const fn moving(changed_at: u64, moved: Moved) -> PickState {
    PickState::Moving {
        changed_at: Ms(changed_at),
        moved,
    }
}
const fn blind(why: Blind) -> PickState {
    PickState::Blind { why }
}
const fn frame(at: u64, class: Class) -> PickEvent {
    PickEvent::Frame { at: Ms(at), class }
}
fn step(state: PickState, event: PickEvent) -> (PickState, Option<Keep>) {
    stepped(state, event, SETTLE)
}

#[test]
fn empty_the_first_frame_is_kept_whatever_it_is_called() {
    for class in [Class::Same, Class::Small, Class::Big] {
        assert_eq!(
            step(PickState::Empty, frame(0, class)),
            (STEADY, Some(Keep::First))
        );
    }
}

#[test]
fn empty_a_frame_that_cannot_be_taken_is_blind_and_a_closed_stream_is_over() {
    let why = Blind::Paused;
    assert_eq!(
        step(PickState::Empty, PickEvent::Blind { why }),
        (blind(why), None)
    );
    assert_eq!(
        step(PickState::Empty, PickEvent::Closed),
        (PickState::Closed, None)
    );
}

#[test]
fn steady_the_same_frame_stays_steady_and_keeps_nothing() {
    assert_eq!(step(STEADY, frame(500, Class::Same)), (STEADY, None));
}

#[test]
fn steady_a_small_change_starts_moving_and_remembers_it_was_a_change() {
    assert_eq!(
        step(STEADY, frame(500, Class::Small)),
        (moving(500, Moved::Changed), None)
    );
}

#[test]
fn steady_a_big_change_starts_moving_and_remembers_it_is_another_screen() {
    assert_eq!(
        step(STEADY, frame(500, Class::Big)),
        (moving(500, Moved::NewScreen), None)
    );
}

#[test]
fn steady_blind_and_closed() {
    let why = Blind::Failed;
    assert_eq!(step(STEADY, PickEvent::Blind { why }), (blind(why), None));
    assert_eq!(step(STEADY, PickEvent::Closed), (PickState::Closed, None));
}

#[test]
fn moving_the_same_frame_before_it_has_settled_stays_moving() {
    let state = moving(1000, Moved::Changed);
    assert_eq!(step(state, frame(1500, Class::Same)), (state, None));
    assert_eq!(step(state, frame(1699, Class::Same)), (state, None));
}

#[test]
fn moving_the_same_frame_once_it_has_settled_is_kept_with_what_moved() {
    for moved in [Moved::Changed, Moved::NewScreen] {
        assert_eq!(
            step(moving(1000, moved), frame(1700, Class::Same)),
            (STEADY, Some(Keep::Settled(moved)))
        );
    }
    assert_eq!(
        step(moving(1000, Moved::Changed), frame(9000, Class::Same)),
        (STEADY, Some(Keep::Settled(Moved::Changed)))
    );
}

#[test]
fn moving_a_small_change_stays_moving_from_now_and_keeps_what_it_was() {
    assert_eq!(
        step(moving(1000, Moved::Changed), frame(1500, Class::Small)),
        (moving(1500, Moved::Changed), None)
    );
    assert_eq!(
        step(moving(1000, Moved::NewScreen), frame(1500, Class::Small)),
        (moving(1500, Moved::NewScreen), None),
        "another screen that is still drawing itself is still another screen"
    );
}

#[test]
fn moving_a_big_change_stays_moving_from_now_as_another_screen() {
    for moved in [Moved::Changed, Moved::NewScreen] {
        assert_eq!(
            step(moving(1000, moved), frame(1500, Class::Big)),
            (moving(1500, Moved::NewScreen), None)
        );
    }
}

#[test]
fn moving_blind_and_closed() {
    let why = Blind::Ended;
    let state = moving(1000, Moved::Changed);
    assert_eq!(step(state, PickEvent::Blind { why }), (blind(why), None));
    assert_eq!(step(state, PickEvent::Closed), (PickState::Closed, None));
}

#[test]
fn blind_any_frame_is_kept_as_seen_again() {
    for class in [Class::Same, Class::Small, Class::Big] {
        assert_eq!(
            step(blind(Blind::Paused), frame(2000, class)),
            (STEADY, Some(Keep::SeenAgain))
        );
    }
}

#[test]
fn blind_stays_blind_with_the_newest_reason_and_closes() {
    assert_eq!(
        step(blind(Blind::Paused), PickEvent::Blind { why: Blind::Ended }),
        (blind(Blind::Ended), None)
    );
    assert_eq!(
        step(blind(Blind::Paused), PickEvent::Closed),
        (PickState::Closed, None)
    );
}

#[test]
fn closed_nothing_happens_any_more() {
    for event in [
        frame(1, Class::Big),
        PickEvent::Blind { why: Blind::Failed },
        PickEvent::Closed,
    ] {
        assert_eq!(step(PickState::Closed, event), (PickState::Closed, None));
    }
}

#[test]
fn at_the_end_of_a_sentence_a_moving_stream_keeps_the_frame_it_has() {
    for drift in [Drift::None, Drift::Slight, Drift::Clear] {
        assert_eq!(
            at_speech_end(moving(1000, Moved::Changed), drift),
            Some(Keep::StillMoving)
        );
        assert_eq!(
            at_speech_end(moving(1000, Moved::NewScreen), drift),
            Some(Keep::StillMoving)
        );
    }
}

#[test]
fn at_the_end_of_a_sentence_a_steady_stream_keeps_its_frame_by_how_far_it_drifted_from_the_kept_one()
 {
    assert_eq!(at_speech_end(STEADY, Drift::None), None);
    assert_eq!(at_speech_end(STEADY, Drift::Slight), Some(Keep::Refreshed));
    assert_eq!(
        at_speech_end(STEADY, Drift::Clear),
        Some(Keep::Settled(Moved::Changed)),
        "steps each too small to count added up to a change of the screen"
    );
}

#[test]
fn at_the_end_of_a_sentence_a_stream_with_no_frame_keeps_nothing() {
    for state in [PickState::Empty, blind(Blind::Paused), PickState::Closed] {
        assert_eq!(at_speech_end(state, Drift::Clear), None, "{state:?}");
    }
}
