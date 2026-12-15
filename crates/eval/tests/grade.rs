//! Each way to judge: a right reply, a wrong one, and one that states no answer.

use screen_eval::grade::{Judge, Verdict, graded};

const NUMBER: Judge = Judge::Number { tolerance: 0.005 };

#[test]
fn the_answer_is_what_follows_the_last_answer_line() {
    let reply = "It costs 3 times 19.99.\nANSWER: 12\nSorry, I mean:\nANSWER: 59.97";
    assert_eq!(graded(NUMBER, "59.97", reply), Verdict::Right, "{reply}");
    assert_eq!(
        graded(NUMBER, "12", reply),
        Verdict::Wrong,
        "an answer taken back"
    );
}

#[test]
fn a_reply_with_no_answer_line_states_no_answer_whatever_else_it_says() {
    for reply in [
        "",
        "The price is 59.97.",
        "answer 59.97",
        "ANSWER:",
        "ANSWER:   ",
    ] {
        assert_eq!(
            graded(NUMBER, "59.97", reply),
            Verdict::NoAnswer,
            "{reply:?}"
        );
    }
}

#[test]
fn a_number_is_right_within_the_tolerance_whatever_is_written_around_it() {
    for reply in [
        "ANSWER: 14.47",
        "answer: $14.47",
        "ANSWER: 14.47 美元",
        "ANSWER: USD 14.470",
        "ANSWER: **14.47**",
    ] {
        assert_eq!(graded(NUMBER, "14.47", reply), Verdict::Right, "{reply}");
    }
    assert_eq!(
        graded(NUMBER, "1234.5", "ANSWER: 1,234.50"),
        Verdict::Right,
        "thousands"
    );
    assert_eq!(
        graded(NUMBER, "-3", "ANSWER: -3"),
        Verdict::Right,
        "a negative number"
    );
    for reply in [
        "ANSWER: 14.48",
        "ANSWER: 14",
        "ANSWER: 144.7",
        "ANSWER: unknown",
        "ANSWER: about a dozen",
    ] {
        assert_eq!(graded(NUMBER, "14.47", reply), Verdict::Wrong, "{reply}");
    }
    let whole = Judge::Number { tolerance: 0.0 };
    assert_eq!(
        graded(whole, "12", "ANSWER: 12"),
        Verdict::Right,
        "no tolerance, the same"
    );
    assert_eq!(
        graded(whole, "12", "ANSWER: 12.5"),
        Verdict::Wrong,
        "no tolerance, off"
    );
    assert_eq!(
        graded(whole, "12", "ANSWER: 12 reviews"),
        Verdict::Right,
        "a unit after it"
    );
}

#[test]
fn a_number_is_read_whatever_punctuation_ends_the_line() {
    for reply in [
        "ANSWER: 59.97.",
        "ANSWER: 59.97。",
        "ANSWER: 59.97!",
        "ANSWER: 59.97 。",
    ] {
        assert_eq!(graded(NUMBER, "59.97", reply), Verdict::Right, "{reply}");
    }
}

#[test]
fn a_number_keeps_its_sign() {
    assert_eq!(
        graded(NUMBER, "-3", "ANSWER: 3"),
        Verdict::Wrong,
        "a loss is not a gain"
    );
    assert_eq!(
        graded(NUMBER, "3", "ANSWER: -3"),
        Verdict::Wrong,
        "nor the other way"
    );
    assert_eq!(
        graded(NUMBER, "-3", "ANSWER: -3.01"),
        Verdict::Wrong,
        "and the tolerance holds"
    );
}

#[test]
fn the_tolerance_is_how_far_off_a_number_may_be_and_no_further() {
    let tenth = Judge::Number { tolerance: 0.1 };
    assert_eq!(
        graded(tenth, "10", "ANSWER: 10.1"),
        Verdict::Right,
        "as far as the tolerance"
    );
    assert_eq!(
        graded(tenth, "10", "ANSWER: 9.9"),
        Verdict::Right,
        "either way"
    );
    assert_eq!(
        graded(tenth, "10", "ANSWER: 10.2"),
        Verdict::Wrong,
        "further than it"
    );
    assert_eq!(
        graded(NUMBER, "14.47", "ANSWER: 14.475"),
        Verdict::Right,
        "the default, as far as it goes"
    );
    assert_eq!(
        graded(NUMBER, "14.47", "ANSWER: 14.476"),
        Verdict::Wrong,
        "and beyond"
    );
}

#[test]
fn a_number_is_the_first_one_in_the_answer() {
    assert_eq!(
        graded(NUMBER, "3", "ANSWER: 3 of 12"),
        Verdict::Right,
        "the first"
    );
    assert_eq!(
        graded(NUMBER, "12", "ANSWER: 3 of 12"),
        Verdict::Wrong,
        "not the second"
    );
}

#[test]
fn exact_text_is_the_same_but_for_case_spaces_and_what_wraps_it() {
    for reply in [
        "ANSWER: B00CPTR7WS",
        "ANSWER:  b00cptr7ws ",
        "ANSWER: `B00CPTR7WS`.",
        "ANSWER: \"B00CPTR7WS\"",
        "ANSWER: **B00CPTR7WS**",
    ] {
        assert_eq!(
            graded(Judge::Exact, "B00CPTR7WS", reply),
            Verdict::Right,
            "{reply}"
        );
    }
    for reply in [
        "ANSWER: B00CPTR7W5",
        "ANSWER: SKU B00CPTR7WS",
        "ANSWER: unknown",
    ] {
        assert_eq!(
            graded(Judge::Exact, "B00CPTR7WS", reply),
            Verdict::Wrong,
            "{reply}"
        );
    }
    assert_eq!(
        graded(Judge::Exact, "In stock", "ANSWER: in  stock"),
        Verdict::Right,
        "inner spaces"
    );
}

#[test]
fn a_set_is_the_same_things_in_any_order() {
    let truth = "red, green, blue";
    for reply in [
        "ANSWER: blue, red, green",
        "ANSWER: Red，green、 BLUE",
        "ANSWER: red; green; blue.",
    ] {
        assert_eq!(graded(Judge::Set, truth, reply), Verdict::Right, "{reply}");
    }
    for reply in [
        "ANSWER: red, green",
        "ANSWER: red, green, blue, black",
        "ANSWER: red, green, bleu",
        "ANSWER: unknown",
    ] {
        assert_eq!(graded(Judge::Set, truth, reply), Verdict::Wrong, "{reply}");
    }
    assert_eq!(
        graded(Judge::Set, "a, a, b", "ANSWER: b, a"),
        Verdict::Right,
        "named twice is one thing"
    );
}

#[test]
fn unicode_compatibility_digits_and_minus_compare_equal_in_grader_v2() {
    assert_eq!(graded(Judge::Exact, "H2O", "ANSWER: H₂O"), Verdict::Right);
    assert_eq!(graded(Judge::Exact, "CO2", "ANSWER: CO₂"), Verdict::Right);
    assert_eq!(
        graded(Judge::Exact, "B00123", "ANSWER: Ｂ００１２３"),
        Verdict::Right
    );
    assert_eq!(graded(NUMBER, "-3.5", "ANSWER: −3.5"), Verdict::Right);
}

#[test]
fn a_box_judge_checks_pixel_coordinates_inside_target_rectangle_with_tolerance() {
    let judge = Judge::Box { tolerance: 6.0 };
    assert_eq!(
        graded(judge, "100,200,80,30", "Click there.\nANSWER: 140, 215"),
        Verdict::Right
    );
    assert_eq!(
        graded(judge, "100,200,80,30", "ANSWER: {\"x\": 95, \"y\": 200}"),
        Verdict::Right
    );
    assert_eq!(
        graded(judge, "100,200,80,30", "ANSWER: 90, 215"),
        Verdict::Wrong
    );
    assert_eq!(
        graded(judge, "100,200,80,30", "ANSWER: unknown"),
        Verdict::Wrong
    );
}
