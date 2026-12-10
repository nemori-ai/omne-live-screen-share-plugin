//! Comparing two ways on the same questions: paired differences, clustered by the scenario they came from.

/// Numbers from a seed, each below 2^32, the same on any machine.
#[derive(Debug, Clone, Copy)]
pub struct Sequence(pub u32);

impl Sequence {
    /// The next number, below `below`.
    pub fn next(&mut self, below: u32) -> u32 {
        self.0 = self.0.wrapping_add(0x6d2b_79f5);
        let mut mixed = self.0;
        mixed = (mixed ^ (mixed >> 15)).wrapping_mul(mixed | 1);
        mixed ^= mixed.wrapping_add((mixed ^ (mixed >> 7)).wrapping_mul(mixed | 0x3d));
        (mixed ^ (mixed >> 14)) % below.max(1)
    }
}

/// One cluster of paired differences: every question of one scenario.
#[derive(Debug, Clone, PartialEq)]
pub struct Cluster {
    /// The scenario the questions came from.
    pub of: String,
    /// One difference for each question: the candidate minus the one it is held against.
    pub differences: Vec<f64>,
}

/// What a comparison found.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Interval {
    /// The mean difference over every question.
    pub middle: f64,
    /// The low end of the interval.
    pub low: f64,
    /// The high end.
    pub high: f64,
    /// How many questions it is of.
    pub questions: usize,
    /// How many scenarios they came from.
    pub clusters: usize,
}

/// Where a difference stands against a margin of equivalence.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[non_exhaustive]
pub enum Stands {
    /// The whole interval is within the margin: the two are as good as each other.
    Equivalent,
    /// The whole interval is above zero.
    Better,
    /// The whole interval is below zero.
    Worse,
    /// Neither: too few questions, or too much spread, to say.
    Unclear,
}

const DRAWS: usize = 2000;

fn mean(of: &[f64]) -> f64 {
    if of.is_empty() {
        return 0.0;
    }
    #[expect(
        clippy::cast_precision_loss,
        clippy::as_conversions,
        reason = "counts far below 2^52"
    )]
    let many = of.len() as f64;
    of.iter().sum::<f64>() / many
}

/// The interval of the mean paired difference, by drawing whole scenarios again and again.
///
/// Scenarios are drawn, not questions: the questions of one scenario are not independent of each other.
#[must_use]
pub fn interval(clusters: &[Cluster], confidence: f64, seed: u32) -> Interval {
    let every: Vec<f64> = clusters
        .iter()
        .flat_map(|one| one.differences.clone())
        .collect();
    let found = Interval {
        middle: mean(&every),
        low: f64::NAN,
        high: f64::NAN,
        questions: every.len(),
        clusters: clusters.len(),
    };
    if clusters.len() < 2 || every.is_empty() {
        return found;
    }
    let mut numbers = Sequence(seed);
    let mut means = Vec::with_capacity(DRAWS);
    for _ in 0..DRAWS {
        let mut drawn = Vec::with_capacity(every.len());
        for _ in 0..clusters.len() {
            let which = numbers.next(u32::try_from(clusters.len()).unwrap_or(u32::MAX));
            drawn.extend(
                clusters[usize::try_from(which).unwrap_or(0)]
                    .differences
                    .iter()
                    .copied(),
            );
        }
        means.push(mean(&drawn));
    }
    means.sort_by(f64::total_cmp);
    let outside = (1.0 - confidence) / 2.0;
    #[expect(
        clippy::cast_precision_loss,
        clippy::as_conversions,
        reason = "DRAWS is 2000"
    )]
    let draws = DRAWS as f64;
    let at = |share: f64| {
        #[expect(
            clippy::cast_possible_truncation,
            clippy::cast_sign_loss,
            clippy::as_conversions,
            reason = "a share of 2000"
        )]
        let index = ((share * draws).round() as usize).min(DRAWS - 1);
        means[index]
    };
    Interval {
        low: at(outside),
        high: at(1.0 - outside),
        ..found
    }
}

/// Where a difference stands: equivalent within the margin by the narrow interval, better or worse by the wide one.
#[must_use]
pub fn stands(narrow: Interval, wide: Interval, margin: f64) -> Stands {
    if narrow.low.is_nan() || wide.low.is_nan() {
        return Stands::Unclear;
    }
    if narrow.low > -margin && narrow.high < margin {
        return Stands::Equivalent;
    }
    if wide.low > 0.0 {
        return Stands::Better;
    }
    if wide.high < 0.0 {
        return Stands::Worse;
    }
    Stands::Unclear
}

/// The smallest difference this many questions could tell from zero, at this spread: half the width of the interval.
#[must_use]
pub fn smallest_told_apart(clusters: &[Cluster], seed: u32) -> f64 {
    let found = interval(clusters, 0.95, seed);
    if found.low.is_nan() {
        return f64::NAN;
    }
    (found.high - found.low) / 2.0
}
