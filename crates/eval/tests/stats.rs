//! Paired differences clustered by scenario, and where they stand against a margin.

use screen_eval::stats::{Cluster, Sequence, Stands, interval, smallest_told_apart, stands};

fn cluster(of: &str, differences: &[f64]) -> Cluster {
    Cluster {
        of: of.to_owned(),
        differences: differences.to_vec(),
    }
}

/// Clusters that all say the same thing, so the interval must be tight around it.
fn flat(many: usize, value: f64) -> Vec<Cluster> {
    (0..many)
        .map(|at| cluster(&format!("s{at}"), &[value; 4]))
        .collect()
}

#[test]
fn a_difference_every_scenario_agrees_on_is_told_from_zero() {
    let found = interval(&flat(12, 0.25), 0.95, 7);
    assert_eq!(found.questions, 48);
    assert_eq!(found.clusters, 12);
    assert!((found.middle - 0.25).abs() < 1e-9, "{found:?}");
    assert!(
        found.low > 0.0 && found.high < 0.5,
        "a difference all agree on has no spread: {found:?}"
    );
}

#[test]
fn a_difference_the_scenarios_disagree_on_is_not_told_from_zero() {
    let mixed: Vec<Cluster> = (0..12)
        .map(|at| {
            cluster(
                &format!("s{at}"),
                &[if at % 2 == 0 { 1.0 } else { -1.0 }; 4],
            )
        })
        .collect();
    let found = interval(&mixed, 0.95, 7);
    assert!(found.low < 0.0 && found.high > 0.0, "{found:?}");
}

#[test]
fn the_questions_of_one_scenario_are_not_counted_as_many_scenarios() {
    // The same forty-eight numbers: as twelve scenarios of four, and as one scenario of forty-eight.
    let split = interval(&flat(12, 0.25), 0.95, 7);
    let whole = interval(&[cluster("s", &[0.25; 48])], 0.95, 7);
    assert_eq!(split.questions, whole.questions);
    assert_eq!(whole.clusters, 1);
    assert!(
        whole.low.is_nan(),
        "one cluster cannot be drawn again: {whole:?}"
    );
}

#[test]
fn where_a_difference_stands_against_a_margin() {
    let small = flat(12, 0.01);
    let narrow = interval(&small, 0.90, 7);
    let wide = interval(&small, 0.95, 7);
    assert_eq!(
        stands(narrow, wide, 0.05),
        Stands::Equivalent,
        "inside the margin"
    );
    assert_eq!(
        stands(narrow, wide, 0.005),
        Stands::Better,
        "outside it and above zero"
    );
    let worse = flat(12, -0.2);
    let (n, w) = (interval(&worse, 0.90, 7), interval(&worse, 0.95, 7));
    assert_eq!(stands(n, w, 0.05), Stands::Worse);
    let mixed: Vec<Cluster> = (0..12)
        .map(|at| {
            cluster(
                &format!("s{at}"),
                &[if at % 2 == 0 { 1.0 } else { -1.0 }; 4],
            )
        })
        .collect();
    let (n, w) = (interval(&mixed, 0.90, 7), interval(&mixed, 0.95, 7));
    assert_eq!(stands(n, w, 0.05), Stands::Unclear, "wide either way");
}

/// Scenarios drawn from one population that differs within itself, as real ones do: five kinds, repeated.
fn varied(many: usize) -> Vec<Cluster> {
    (0..many)
        .map(|at| {
            #[expect(
                clippy::cast_precision_loss,
                clippy::as_conversions,
                reason = "a small count"
            )]
            let tilt = ((at % 5) as f64) / 10.0 - 0.2;
            cluster(&format!("s{at}"), &[tilt, tilt + 0.2, tilt - 0.1, tilt])
        })
        .collect()
}

#[test]
fn fewer_scenarios_tell_apart_less() {
    let few = smallest_told_apart(&varied(3), 7);
    let many = smallest_told_apart(&varied(24), 7);
    println!("three scenarios tell apart {few:.3}; twenty-four tell apart {many:.3}");
    assert!(many < few, "{many} is not finer than {few}");
    assert!(few > 0.0, "scenarios that differ have spread");
}

#[test]
fn the_same_seed_draws_the_same_interval_and_another_seed_another() {
    let some = varied(9);
    assert_eq!(interval(&some, 0.95, 11), interval(&some, 0.95, 11));
    assert_ne!(interval(&some, 0.95, 11), interval(&some, 0.95, 12));
}

#[test]
fn the_numbers_of_a_seed_spread_over_their_range() {
    let mut numbers = Sequence(3);
    let mut seen = std::collections::BTreeSet::new();
    for _ in 0..600 {
        seen.insert(numbers.next(50));
    }
    println!("600 draws below 50 gave {} distinct", seen.len());
    assert_eq!(seen.len(), 50, "every one of fifty should come up");
}
