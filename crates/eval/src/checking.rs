//! The record C17 asks of every question: that the screen holds its answer, and that listening alone does not.

use std::{collections::BTreeMap, fmt::Write as _};

use serde::Serialize;

use crate::{bench::One, way::Way};

/// The ways that see the screen: the question is answered with the screen in view when one of them answers it.
pub const SEEING: [Way; 3] = [Way::Lean, Way::Full, Way::Every];

/// What a run says of one question.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Checked {
    /// Which scenario asks it.
    pub scenario: String,
    /// Which question of that scenario.
    pub question: String,
    /// Whether the scenario says the answer is only on the screen.
    pub needs_picture: bool,
    /// Whether this question asks for a refusal: a control's blind question, whose answer is that it cannot be
    /// known. Answering it while nothing can be seen is what it is for, not a sign the picture was not needed.
    pub refusing: bool,
    /// The way that sees the screen and answered it best.
    pub best: &'static str,
    /// How often that way answered it right, of how often it was asked.
    pub seeing: (u64, u64),
    /// How often the way that only listens answered it right, of how often it was asked.
    pub blind: (u64, u64),
    /// The same for every way that was asked, by its name: what tells where one way fails and another does not.
    pub ways: BTreeMap<&'static str, (u64, u64)>,
}

impl Checked {
    /// Whether the screen holds the answer: the best way that sees it answers it more often than not.
    #[must_use]
    pub fn on_screen(&self) -> bool {
        self.seeing.1 > 0 && self.seeing.0 * 2 > self.seeing.1
    }

    /// Whether listening alone gets a question that was marked as needing the picture.
    ///
    /// A question that asks for a refusal is left out: being right with nothing to see is the whole of what it
    /// measures, and counting it here would say the benchmark's own controls are broken.
    #[must_use]
    pub fn heard_instead(&self) -> bool {
        self.needs_picture && !self.refusing && self.blind.1 > 0 && self.blind.0 * 2 > self.blind.1
    }

    /// What is wrong with this question, if anything.
    ///
    /// A question no way answers is not wrong: that is what the benchmark is for, and C18 says such a scenario is
    /// put at another tier or asked differently. A question marked as needing the picture that listening alone
    /// answers is wrong: either the words carry the answer or the mark is false.
    #[must_use]
    pub fn fault(&self) -> Option<String> {
        self.heard_instead().then(|| {
            format!(
                "{}/{}：标了要图，却被只听话的那一路答对 {}/{}",
                self.scenario, self.question, self.blind.0, self.blind.1
            )
        })
    }

    /// What a question no way answered looks like in the report, for C18 to act on.
    #[must_use]
    pub fn unanswered(&self) -> Option<String> {
        (!self.on_screen()).then(|| {
            format!(
                "{}/{}：看得见屏幕的三路都没答对，最好的一路是 {}，{}/{}",
                self.scenario, self.question, self.best, self.seeing.0, self.seeing.1
            )
        })
    }
}

/// The question a run of one instance belongs to: the instance is `data/question/run`.
fn question_of(instance: &str) -> &str {
    let mut parts = instance.split('/');
    parts.next();
    parts.next().unwrap_or(instance)
}

/// How often one way answered a question right, of how often it was asked.
type Count = (u64, u64);
/// What every way came to on one question: whether the answer is only on the screen, whether the question asks
/// for a refusal, and how each way did.
type Asked = (bool, bool, BTreeMap<Way, Count>);

/// Whether a question asks for a refusal: a control's blind question, named as the controls name them.
fn refusing(one: &One, question: &str) -> bool {
    one.tier == "control" && question.starts_with("blind")
}

/// Whether one way answered right a larger share of the times it was asked than another did.
///
/// Compared by cross-multiplication, which is exact: a way asked no times is behind every way that was asked.
fn ahead(one: Count, than: Count) -> bool {
    one.0 * than.1 > than.0 * one.1
}

/// One record a question, from every run of every way.
#[must_use]
pub fn checked(each: &BTreeMap<Way, Vec<One>>) -> Vec<Checked> {
    let mut asked: BTreeMap<(String, String), Asked> = BTreeMap::new();
    for (way, ones) in each {
        for one in ones {
            let key = (one.scenario.clone(), question_of(&one.instance).to_owned());
            let question = question_of(&one.instance);
            let cell = asked.entry(key).or_default();
            cell.0 = one.needs_picture;
            cell.1 = refusing(one, question);
            let count = cell.2.entry(*way).or_default();
            count.0 += u64::from(one.right);
            count.1 += 1;
        }
    }
    asked
        .into_iter()
        .map(
            |((scenario, question), (needs_picture, refusing, counts))| {
                // The ways are tried from the leanest: on a tie the record names the cheapest way that gets it.
                let count = |way: Way| counts.get(&way).copied().unwrap_or((0, 0));
                let mut best = (SEEING[0], count(SEEING[0]));
                for way in SEEING {
                    if ahead(count(way), best.1) {
                        best = (way, count(way));
                    }
                }
                Checked {
                    scenario,
                    question,
                    needs_picture,
                    refusing,
                    best: best.0.name(),
                    seeing: best.1,
                    blind: counts.get(&Way::Blind).copied().unwrap_or((0, 0)),
                    ways: counts
                        .iter()
                        .map(|(way, count)| (way.name(), *count))
                        .collect(),
                }
            },
        )
        .collect()
}

/// The record as a page, and every question it says nothing good of.
#[must_use]
pub fn page(records: &[Checked]) -> (String, Vec<String>) {
    let faults: Vec<String> = records.iter().filter_map(Checked::fault).collect();
    let unanswered: Vec<String> = records.iter().filter_map(Checked::unanswered).collect();
    let on_screen = records.iter().filter(|one| one.on_screen()).count();
    let needing = records.iter().filter(|one| one.needs_picture).count();
    let heard = records.iter().filter(|one| one.heard_instead()).count();
    let refusing = records.iter().filter(|one| one.refusing).count();
    let mut said = format!(
        "## 核题的记录\n\n每道题两件事：看着屏幕答得对，标了「要图」的只听话答不对。一道题的「看着屏幕」取看得见屏幕的三路里最好的一路，\
         过半数答对算对。\n\n题 {} 道 · 看着屏幕答得对 {on_screen} 道 · 标了要图的 {needing} 道，其中被只听话答对的 {heard} 道 · 要的是「答不上来」的 {refusing} 道（对照的盲题，不在这一条里判）\n\n\
         | 场景 | 题 | 要图 | 看着屏幕最好的一路 | 对/问 | 只听话 对/问 |\n| --- | --- | --- | --- | --- | --- |\n",
        records.len(),
    );
    for one in records {
        let _ = writeln!(
            said,
            "| {} | {} | {} | {} | {}/{} | {}/{} |",
            one.scenario,
            one.question,
            if one.needs_picture { "是" } else { "否" },
            one.best,
            one.seeing.0,
            one.seeing.1,
            one.blind.0,
            one.blind.1,
        );
    }
    if !unanswered.is_empty() {
        let _ = writeln!(
            said,
            "\n没有一路答对的题 {} 道。它们不是缺陷，是这份基准要量的东西；照 C18，不顺难度次序的场景重定档或改题：\n",
            unanswered.len()
        );
        for why in &unanswered {
            let _ = writeln!(said, "- {why}");
        }
    }
    (said, faults)
}
