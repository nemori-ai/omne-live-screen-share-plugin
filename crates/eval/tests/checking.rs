//! The record of a run, question by question: the screen holds the answer, and listening alone does not.

use std::collections::BTreeMap;

use screen_eval::{
    bench::One,
    checking::{self, Checked},
    way::Way,
};

/// Whether a question can be answered without seeing the screen, and whether a run got it right.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Needs {
    /// Only the picture holds the answer.
    Picture,
    /// The words are enough.
    Nothing,
}

#[derive(Clone, Copy)]
enum Got {
    /// The answer asked for.
    Right,
    /// Something else.
    Wrong,
}

/// What one run of one way over one piece of data came to.
fn one(question: &str, needs: Needs, data: &str, run: u64, got: Got) -> One {
    at_tier("easy", question, needs, data, run, got)
}

fn at_tier(tier: &str, question: &str, needs: Needs, data: &str, run: u64, got: Got) -> One {
    One {
        scenario: "design-easy-1".to_owned(),
        domain: "design".to_owned(),
        tier: tier.to_owned(),
        instance: format!("{data}/{question}/{run}"),
        right: matches!(got, Got::Right),
        no_answer: false,
        needs_picture: needs == Needs::Picture,
        pictures: 1,
        bytes: 1000,
        prompt: 100,
        completion: 10,
        reasoning: 0,
        cost: 0.0,
        steps: 1,
        tools: 0,
    }
}

/// A question asked over three pieces of data, three runs each, where each way is right this often of nine.
fn asked(question: &str, needs: Needs, right: &[(Way, u64)]) -> BTreeMap<Way, Vec<One>> {
    let mut each: BTreeMap<Way, Vec<One>> = BTreeMap::new();
    for (way, mut left) in right.iter().copied() {
        for data in ["one", "two", "three"] {
            for run in 1..=3 {
                let got = if left > 0 { Got::Right } else { Got::Wrong };
                left = left.saturating_sub(1);
                each.entry(way)
                    .or_default()
                    .push(one(question, needs, data, run, got));
            }
        }
    }
    each
}

const ALL: [Way; 4] = [Way::Blind, Way::Lean, Way::Full, Way::Every];

#[test]
fn the_way_that_sees_best_is_the_one_the_record_names() {
    let each = asked(
        "icons",
        Needs::Picture,
        &[
            (Way::Blind, 0),
            (Way::Lean, 3),
            (Way::Full, 9),
            (Way::Every, 5),
        ],
    );
    assert_eq!(
        checking::checked(&each),
        [Checked {
            scenario: "design-easy-1".to_owned(),
            question: "icons".to_owned(),
            needs_picture: true,
            refusing: false,
            best: "full",
            seeing: (9, 9),
            blind: (0, 9),
            ways: [
                ("blind", (0, 9)),
                ("every", (5, 9)),
                ("full", (9, 9)),
                ("lean", (3, 9))
            ]
            .into(),
        }]
    );
}

#[test]
fn a_question_the_best_seeing_way_mostly_answers_is_on_the_screen() {
    let each = asked(
        "icons",
        Needs::Picture,
        &ALL.map(|way| (way, u64::from(way != Way::Blind) * 5)),
    );
    let records = checking::checked(&each);
    assert!(records[0].on_screen());
    assert_eq!(records[0].fault(), None);
}

#[test]
fn a_question_no_seeing_way_mostly_answers_is_listed_for_c18_not_called_a_fault() {
    let each = asked(
        "icons",
        Needs::Picture,
        &ALL.map(|way| (way, u64::from(way != Way::Blind) * 4)),
    );
    let records = checking::checked(&each);
    assert!(!records[0].on_screen());
    // Not a fault: a question no way answers is what the benchmark is for, and C18 is what acts on it.
    assert_eq!(records[0].fault(), None);
    assert_eq!(
        records[0].unanswered().as_deref(),
        Some("design-easy-1/icons：看得见屏幕的三路都没答对，最好的一路是 lean，4/9")
    );
}

#[test]
fn a_question_marked_as_needing_the_picture_that_listening_answers_is_a_fault() {
    let each = asked(
        "icons",
        Needs::Picture,
        &[
            (Way::Blind, 5),
            (Way::Lean, 9),
            (Way::Full, 9),
            (Way::Every, 9),
        ],
    );
    let records = checking::checked(&each);
    assert!(records[0].heard_instead());
    assert_eq!(
        records[0].fault().as_deref(),
        Some("design-easy-1/icons：标了要图，却被只听话的那一路答对 5/9")
    );
}

#[test]
fn listening_answering_a_question_not_marked_as_needing_the_picture_is_no_fault() {
    let each = asked(
        "icons",
        Needs::Nothing,
        &[
            (Way::Blind, 9),
            (Way::Lean, 9),
            (Way::Full, 9),
            (Way::Every, 9),
        ],
    );
    let records = checking::checked(&each);
    assert!(!records[0].heard_instead());
    assert_eq!(records[0].fault(), None);
}

#[test]
fn the_page_counts_what_it_lists_and_hands_back_every_fault() {
    let mut each = asked(
        "icons",
        Needs::Picture,
        &[
            (Way::Blind, 0),
            (Way::Lean, 9),
            (Way::Full, 9),
            (Way::Every, 9),
        ],
    );
    for (way, ones) in asked(
        "text",
        Needs::Picture,
        &[
            (Way::Blind, 9),
            (Way::Lean, 0),
            (Way::Full, 0),
            (Way::Every, 0),
        ],
    ) {
        each.entry(way).or_default().extend(ones);
    }
    let records = checking::checked(&each);
    let (page, faults) = checking::page(&records);
    assert!(
        page.contains("题 2 道 · 看着屏幕答得对 1 道 · 标了要图的 2 道，其中被只听话答对的 1 道")
    );
    assert!(page.contains("| design-easy-1 | icons | 是 | lean | 9/9 | 0/9 |"));
    assert_eq!(
        faults,
        ["design-easy-1/text：标了要图，却被只听话的那一路答对 9/9"]
    );
    assert!(page.contains("没有一路答对的题 1 道"));
    assert!(page.contains("- design-easy-1/text：看得见屏幕的三路都没答对"));
}

#[test]
fn a_control_asking_for_a_refusal_is_not_a_question_the_words_gave_away() {
    // The answer to a control's blind question is that it cannot be known: being right with nothing to see is
    // the whole of what it measures. Counting it as a question the picture was not needed for would say the
    // benchmark's own controls are broken.
    let mut each: BTreeMap<Way, Vec<One>> = BTreeMap::new();
    for (way, right) in [
        (Way::Blind, 9),
        (Way::Lean, 9),
        (Way::Full, 9),
        (Way::Every, 9),
    ] {
        let mut left = right;
        for data in ["one", "two", "three"] {
            for run in 1..=3 {
                let got = if left > 0 { Got::Right } else { Got::Wrong };
                left -= 1;
                each.entry(way).or_default().push(at_tier(
                    "control",
                    "blind-1",
                    Needs::Picture,
                    data,
                    run,
                    got,
                ));
            }
        }
    }
    let records = checking::checked(&each);
    assert!(records[0].refusing);
    assert_eq!(records[0].fault(), None);
    let (page, faults) = checking::page(&records);
    assert_eq!(faults, Vec::<String>::new());
    assert!(page.contains("要的是「答不上来」的 1 道"));
}
