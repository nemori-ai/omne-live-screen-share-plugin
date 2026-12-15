//! Scoring a reply against the stated answer, without a model: three ways to judge, each a total function.

use serde::Deserialize;

/// Version of the deterministic grader (`1` was raw ASCII folding; `2` folds Unicode compatibility digits/width).
pub const VERSION: u32 = 2;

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
    /// A pixel coordinate `x, y` landing inside a target rectangle `x,y,w,h` within `tolerance` pixels.
    Box {
        /// Extra margin around the rectangle, in pixels (default 6, matching `eval/pointing`).
        #[serde(default = "default_box_tolerance")]
        tolerance: f64,
    },
}

const fn default_box_tolerance() -> f64 {
    6.0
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

/// Maps Unicode subscript, superscript and fullwidth ASCII characters to their plain ASCII equivalents, so
/// typographic forms such as `CO₂`, `H₂O`, `10³` or `ＡＢＣ` compare equal to `CO2`, `H2O`, `103` and `ABC`.
fn compat_char(ch: char) -> char {
    match ch {
        '₀'..='₉' => {
            char::from(b'0' + u8::try_from(u32::from(ch) - u32::from('₀')).unwrap_or(0))
        }
        '⁰' => '0',
        '¹' => '1',
        '²' => '2',
        '³' => '3',
        '⁴'..='⁹' => {
            char::from(b'4' + u8::try_from(u32::from(ch) - u32::from('⁴')).unwrap_or(0))
        }
        '−' | '–' => '-',
        '\u{FF01}'..='\u{FF5E}' => char::from(u8::try_from(u32::from(ch) - 0xFEE0).unwrap_or(b'?')),
        '\u{3000}' => ' ',
        other => other,
    }
}

/// The text of an answer as it is compared: unwrapped, compatibility-folded, in lower case, each run of spaces one space.
fn plain(text: &str) -> String {
    let folded: String = text.chars().map(compat_char).collect();
    folded
        .trim_matches(WRAPPING)
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

/// The first number written in a text: digits, with commas between thousands and one point, and a minus before.
fn first_number(text: &str) -> Option<f64> {
    let folded: String = text.chars().map(compat_char).collect();
    let text = folded.as_str();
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

fn numbers_in(text: &str) -> Vec<f64> {
    let folded: String = text.chars().map(compat_char).collect();
    folded
        .split(|ch: char| !(ch.is_ascii_digit() || ch == '.' || ch == '-'))
        .filter(|part| part.chars().any(|ch| ch.is_ascii_digit()))
        .filter_map(|part| part.parse::<f64>().ok())
        .collect()
}

fn inside_box(answer: &str, truth: &str, tolerance: f64) -> bool {
    let coords = numbers_in(answer);
    let rect = numbers_in(truth);
    let ([px, py, ..], [bx, by, bw, bh, ..]) = (coords.as_slice(), rect.as_slice()) else {
        return false;
    };
    *px >= bx - tolerance - 1e-9
        && *px <= bx + bw + tolerance + 1e-9
        && *py >= by - tolerance - 1e-9
        && *py <= by + bh + tolerance + 1e-9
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
        Judge::Box { tolerance } => inside_box(answer, truth, tolerance),
    };
    if right {
        Verdict::Right
    } else {
        Verdict::Wrong
    }
}
