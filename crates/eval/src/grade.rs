//! Scoring a reply against the stated answer, without a model: three ways to judge, each a total function.

use serde::Deserialize;

/// How a question is judged.
#[derive(Debug, Clone, Copy, PartialEq, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
#[non_exhaustive]
pub enum Judge {
    /// The same text, but for case, spaces and the quotes or full stop around it.
    Exact,
    /// The same number, within this much.
    Number {
        /// The most the reply may be off by.
        tolerance: f64,
    },
    /// The same things, in any order.
    Set,
}

/// What a reply is worth.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[non_exhaustive]
pub enum Verdict {
    /// It states the answer.
    Right,
    /// It states another answer, or says it cannot know.
    Wrong,
    /// It states no answer in the form asked for: counted as wrong, and counted by itself.
    NoAnswer,
}

const MARK: &str = "ANSWER:";
/// What may wrap an answer without being part of it.
const WRAPPING: &[char] = &['*', '`', '"', '\'', '“', '”', '.', '。', ' ', '\t'];
const BETWEEN: &[char] = &[',', '，', '、', ';', '；'];

/// The answer a reply states: what follows the mark on the last line that has anything after it.
fn stated(reply: &str) -> Option<&str> {
    reply.lines().rev().find_map(|line| {
        let (head, rest) = line.trim().split_at_checked(MARK.len())?;
        let rest = rest.trim();
        (head.eq_ignore_ascii_case(MARK) && !rest.is_empty()).then_some(rest)
    })
}

/// The text of an answer as it is compared: unwrapped, in lower case, each run of spaces one space.
fn plain(text: &str) -> String {
    text.trim_matches(WRAPPING)
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

/// The first number written in a text: digits, with commas between thousands and one point, and a minus before.
fn first_number(text: &str) -> Option<f64> {
    let start = text.find(|letter: char| letter.is_ascii_digit())?;
    let negative = text[..start].ends_with('-');
    let mut digits = String::new();
    let mut letters = text[start..].chars().peekable();
    while let Some(letter) = letters.next() {
        let digit_next = letters.peek().is_some_and(char::is_ascii_digit);
        match letter {
            '0'..='9' => digits.push(letter),
            '.' if digit_next && !digits.contains('.') => digits.push(letter),
            ',' if digit_next => {}
            _ => break,
        }
    }
    let number: f64 = digits.parse().ok()?;
    Some(if negative { -number } else { number })
}

fn things(text: &str) -> std::collections::BTreeSet<String> {
    text.split(BETWEEN)
        .map(plain)
        .filter(|thing| !thing.is_empty())
        .collect()
}

/// Judges a reply. A reply that states no answer in the form asked for is [`Verdict::NoAnswer`]; one whose answer
/// cannot be read as what the judge compares (no number in it, say) is wrong.
#[must_use]
pub fn graded(judge: Judge, truth: &str, reply: &str) -> Verdict {
    let Some(answer) = stated(reply) else {
        return Verdict::NoAnswer;
    };
    let right = match judge {
        Judge::Exact => plain(answer) == plain(truth),
        Judge::Number { tolerance } => first_number(answer)
            .zip(first_number(truth))
            .is_some_and(|(said, is)| (said - is).abs() <= tolerance + 1e-9),
        Judge::Set => things(answer) == things(truth),
    };
    if right {
        Verdict::Right
    } else {
        Verdict::Wrong
    }
}
