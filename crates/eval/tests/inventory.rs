//! What the list of scenarios is checked for: every clause of C17, each able to fail on its own.

use std::collections::BTreeMap;

use screen_eval::{
    grade::Judge,
    inventory::{self, DOMAINS, Fault, Listed, TIERS},
    scenario::{About, Event, Piece, Played, Prediction, Question, Questions, Script},
};

/// Whether a question can be answered without seeing the screen.
#[derive(Clone, Copy)]
enum Needs {
    /// Only the picture holds the answer.
    Picture,
    /// The words are enough.
    Nothing,
}

fn question(id: &str, needs: Needs) -> Question {
    Question {
        id: id.to_owned(),
        judge: Judge::Exact,
        needs_picture: matches!(needs, Needs::Picture),
        answer: ["one", "two", "three"]
            .into_iter()
            .map(|data| (data.to_owned(), "yes".to_owned()))
            .collect(),
    }
}

/// A scenario that breaks no clause: four questions over three pieces, every way predicted, a named source.
fn whole(id: &str, domain: &str, tier: &str) -> Listed {
    let ids = ["a", "b", "c", "d"];
    let questions: Vec<Question> = ids
        .iter()
        .map(|each| question(each, Needs::Picture))
        .collect();
    let ways = inventory::WAYS
        .into_iter()
        .map(|way| {
            let said: BTreeMap<String, bool> = ids
                .iter()
                .map(|each| ((*each).to_owned(), way != "blind"))
                .collect();
            (way.to_owned(), said)
        })
        .collect();
    Listed {
        about: About {
            id: id.to_owned(),
            domain: domain.to_owned(),
            tier: tier.to_owned(),
            arena: domain.to_owned(),
            layer: 3,
            data: "three of the set".to_owned(),
            licence: "CC BY 4.0".to_owned(),
            source: Some(serde_json::json!(
                "the catalogue at https://example.org/set, rows 1 to 3, retrieved 2026-12-11"
            )),
            version: 1,
        },
        questions: Questions { questions },
        script: Script {
            freeze: true,
            data: ["one", "two", "three"]
                .into_iter()
                .map(|each| Piece {
                    id: each.to_owned(),
                    fields: [("who".to_owned(), serde_json::json!("Thai Tanic"))]
                        .into_iter()
                        .collect(),
                })
                .collect(),
            takes: ids
                .iter()
                .map(|each| Played {
                    question: (*each).to_owned(),
                    events: Vec::new(),
                })
                .collect(),
        },
        prediction: Prediction { ways },
    }
}

/// The forty-five the benchmark takes, numbered 1 to 3 of each domain and tier, and twenty-five controls.
fn benchmark() -> Vec<Listed> {
    let mut listed = Vec::new();
    for domain in DOMAINS {
        for tier in TIERS {
            for number in 1..=3 {
                listed.push(whole(&format!("{domain}-{tier}-{number}"), domain, tier));
            }
        }
    }
    for number in 1..=25 {
        let mut one = whole(&format!("control-{number}"), "shopping", "control");
        one.questions.questions = (1..=10)
            .map(|each| question(&format!("q{each}"), Needs::Nothing))
            .collect();
        one.prediction.ways = inventory::WAYS
            .into_iter()
            .map(|way| {
                let said: BTreeMap<String, bool> = (1..=10)
                    .map(|each| (format!("q{each}"), way != "blind"))
                    .collect();
                (way.to_owned(), said)
            })
            .collect();
        one.script.takes = (1..=10)
            .map(|each| Played {
                question: format!("q{each}"),
                events: Vec::new(),
            })
            .collect();
        listed.push(one);
    }
    listed
}

fn clauses(listed: &[Listed]) -> Vec<&'static str> {
    let mut clauses: Vec<&'static str> = inventory::faults(listed)
        .into_iter()
        .map(|found| found.clause)
        .collect();
    clauses.dedup();
    clauses
}

#[test]
fn the_benchmark_it_is_asked_for_breaks_no_clause() {
    assert_eq!(inventory::faults(&benchmark()), Vec::new());
}

#[test]
fn a_spare_is_not_one_of_the_forty_five() {
    let mut listed = benchmark();
    listed.push(whole("design-easy-4", "design", "easy"));
    assert_eq!(inventory::faults(&listed), Vec::new());
    assert!(inventory::table(&listed).contains("| design | 3 | 3 | 3 | 3 | 1 |"));
}

#[test]
fn one_scenario_short_is_a_fault_of_the_count_the_domain_and_the_tier() {
    let mut listed = benchmark();
    listed.retain(|one| one.about.id != "design-easy-2");
    assert_eq!(
        clauses(&listed),
        [
            "each domain gives nine",
            "each domain gives three of each tier",
            "the benchmark holds forty-five scenarios",
        ]
    );
}

#[test]
fn a_control_missing_is_a_fault_of_its_own_count() {
    let mut listed = benchmark();
    listed.retain(|one| one.about.id != "control-25");
    assert_eq!(
        clauses(&listed),
        ["there are twenty-five controls beside them"]
    );
}

#[test]
fn a_question_too_few_or_a_piece_of_data_too_few_is_a_fault() {
    let mut listed = benchmark();
    listed[0].questions.questions.pop();
    listed[1].script.data.pop();
    assert_eq!(
        clauses(&listed),
        [
            "a scenario asks four questions, a control ten",
            "each question is asked over three pieces of data",
            "each question states its answer for every piece of data",
        ]
    );
}

#[test]
fn one_scenario_of_an_arena_freezing_where_its_fellows_do_not_is_a_fault() {
    let mut listed = benchmark();
    let one = listed
        .iter_mut()
        .find(|one| one.about.id == "office-middle-3")
        .expect("one of the benchmark");
    one.script.freeze = false;
    assert_eq!(
        clauses(&listed),
        ["the scenarios of one arena agree on whether a style may be injected"]
    );
}

#[test]
fn a_question_the_script_never_plays_is_a_fault() {
    let mut listed = benchmark();
    listed[0].script.takes.pop();
    assert_eq!(clauses(&listed), ["the script plays every question"]);
}

#[test]
fn data_of_the_third_layer_without_a_named_source_is_a_fault() {
    let mut listed = benchmark();
    let one = listed
        .iter_mut()
        .find(|one| one.about.id == "health-easy-1")
        .expect("one of the benchmark");
    one.about.source = None;
    assert_eq!(
        clauses(&listed),
        ["data of the third layer names the generator or catalogue it is from"]
    );
}

#[test]
fn a_source_is_asked_of_a_design_scenario_at_any_layer() {
    let mut listed = benchmark();
    for one in &mut listed {
        if one.about.domain == "design" {
            one.about.layer = 1;
            one.about.source = None;
        }
    }
    assert_eq!(
        clauses(&listed),
        ["a design question asks only what the design data gives or people marked"]
    );
}

#[test]
fn a_layer_outside_the_three_or_a_blank_licence_is_a_fault() {
    let mut listed = benchmark();
    listed[0].about.layer = 4;
    listed[1].about.licence = "  ".to_owned();
    assert_eq!(
        clauses(&listed),
        [
            "a scenario says where its data is from and under which licence",
            "a scenario says which of the three layers it is at",
        ]
    );
}

#[test]
fn a_question_that_needs_the_picture_and_is_answered_blind_is_a_fault() {
    let mut listed = benchmark();
    listed[0]
        .prediction
        .ways
        .get_mut("blind")
        .expect("the blind way")
        .insert("a".to_owned(), true);
    assert_eq!(
        clauses(&listed),
        ["a question that needs the picture is not answered by listening alone"]
    );
}

#[test]
fn words_filled_from_a_field_only_some_pieces_carry_is_a_fault() {
    let mut listed = benchmark();
    listed[0].script.takes[0].events = vec![Event {
        say: Some("{who} 的 Old ID 是多少？".to_owned()),
    }];
    listed[0].script.data[1].fields.remove("who");
    assert_eq!(
        inventory::faults(&listed),
        [Fault {
            clause: "the words of a take are filled from a field every piece of data carries",
            whose: "shopping-easy-1/a".to_owned(),
            found: "`{who}` is not in `two`".to_owned(),
        }]
    );
}

#[test]
fn words_filled_from_a_field_every_piece_carries_is_no_fault() {
    let mut listed = benchmark();
    listed[0].script.takes[0].events = vec![Event {
        say: Some("{who} 的 Old ID 是多少？不是 {} 也不是 {1}。".to_owned()),
    }];
    assert_eq!(inventory::faults(&listed), Vec::new());
}

#[test]
fn benchmark_v2_accepts_extreme_tier_and_four_question_controls_and_catches_missing_scenes() {
    let mut listed = Vec::new();
    for domain in DOMAINS {
        for (number, tier) in [(1, "middle"), (2, "hard"), (3, "extreme")] {
            listed.push(whole(&format!("{domain}-v2-{number}"), domain, tier));
        }
        let mut control = whole(&format!("control-v2-{domain}-1"), domain, "control");
        control.questions.questions = ["a", "b", "c", "d"]
            .into_iter()
            .map(|each| question(each, Needs::Nothing))
            .collect();
        listed.push(control);
    }
    assert_eq!(inventory::faults_v2(&listed), Vec::new());

    listed.pop();
    assert_eq!(
        inventory::faults_v2(&listed)[0].clause,
        "there are five controls beside them"
    );
}

#[test]
fn a_way_or_a_question_left_out_of_the_prediction_is_a_fault() {
    let mut listed = benchmark();
    listed[0].prediction.ways.remove("every");
    listed[1]
        .prediction
        .ways
        .get_mut("lean")
        .expect("the lean way")
        .remove("a");
    assert_eq!(
        clauses(&listed),
        [
            "a prediction speaks for every question of every way",
            "a prediction speaks for every way",
        ]
    );
}
