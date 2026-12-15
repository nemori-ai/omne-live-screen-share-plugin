//! The page a run ends with: for each way of working, how often it was right and what it cost.

use std::fmt::Write as _;

use std::{collections::BTreeMap, fs, path::Path};

use serde::Serialize;
use serde_json::Value;

use crate::{
    grade::{Verdict, graded},
    model::Answer,
    recording::Recording,
    run::{answer_of, recording_of, replay_of},
    scenario::{self, About, Prediction, Questions},
    way::Way,
};

/// What every number of a report carries: without all of it, a reading cannot be made.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Stamp {
    /// The scenarios, their version and the recording they were answered from.
    pub benchmark: String,
    /// The version of the kernel.
    pub kernel: String,
    /// The version of the deterministic grader.
    pub grader: u32,
    /// The model that answered.
    pub model: String,
    /// How many times each question was put.
    pub runs: u64,
    /// The knobs this run turned, if any; empty when it ran on the presets as they stand.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub knobs: String,
    /// The reasoning effort the model was asked with; empty when it was left at its own default.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub effort: String,
}

/// One number of a report.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Reading {
    /// Where it comes from.
    pub stamp: Stamp,
    /// The way of working it is of.
    pub way: &'static str,
    /// What it measures.
    pub what: &'static str,
    /// Its value.
    pub value: f64,
}

#[derive(Debug, Clone, Copy, Default)]
struct Tally {
    asked: u64,
    right: u64,
    no_answer: u64,
    instances: u64,
    always_right: u64,
    needs_asked: u64,
    needs_right: u64,
    free_asked: u64,
    free_right: u64,
    pictures: u64,
    prompt: u64,
    completion: u64,
    tools: u64,
    cost: f64,
}

fn share(part: u64, whole: u64) -> f64 {
    if whole == 0 {
        return 0.0;
    }
    // Counts of a benchmark are far below 2^52: the conversion is exact.
    #[expect(
        clippy::cast_precision_loss,
        clippy::as_conversions,
        reason = "counts far below 2^52"
    )]
    let (part, whole) = (part as f64, whole as f64);
    part / whole
}

fn per(sum: f64, count: u64) -> f64 {
    if count == 0 {
        return 0.0;
    }
    #[expect(
        clippy::cast_precision_loss,
        clippy::as_conversions,
        reason = "counts far below 2^52"
    )]
    let count = count as f64;
    sum / count
}

fn whole(count: u64) -> f64 {
    per(1.0, 1) * {
        #[expect(
            clippy::cast_precision_loss,
            clippy::as_conversions,
            reason = "counts far below 2^52"
        )]
        let count = count as f64;
        count
    }
}

/// How a report says which knobs a run turned: nothing at all when it ran on the presets as they stand.
#[must_use]
pub fn said_knobs(knobs: &str) -> String {
    let effort = crate::way::effort();
    let knobs = if knobs.is_empty() {
        String::new()
    } else {
        format!(" · 旋钮 `{knobs}`")
    };
    let effort = if effort.is_empty() {
        String::new()
    } else {
        format!(" · 推理 `{effort}`")
    };
    format!("{knobs}{effort}")
}

fn percent(value: f64) -> String {
    format!("{:.0}%", value * 100.0)
}

/// Grades every answer of a run and writes its report and its readings.
///
/// # Errors
///
/// When the recording, the scenario or an answer cannot be read. An answer that is missing is an error: a report
/// is of a run that was asked in full.
#[expect(clippy::too_many_lines, reason = "one page, written top to bottom")]
pub fn report(scenario_at: &Path, out: &Path, model: &str, runs: u64) -> Result<String, String> {
    let recording = Recording::open(&recording_of(out))?;
    let about: About = scenario::read(&scenario_at.join("about.json"))?;
    let questions: Questions = scenario::read(&scenario_at.join("questions.json"))?;
    let prediction: Prediction = scenario::read(&scenario_at.join("prediction.json"))?;
    let stamp = Stamp {
        benchmark: format!(
            "{}@{} recording {}",
            about.id,
            about.version,
            &recording.manifest.recording[..16]
        ),
        kernel: screen_kernel::VERSION.to_owned(),
        grader: crate::grade::VERSION,
        model: model.to_owned(),
        runs,
        knobs: crate::way::knobs(),
        effort: crate::way::effort(),
    };
    let mut tallies: BTreeMap<Way, Tally> = BTreeMap::new();
    let mut by_question: BTreeMap<(Way, String), (u64, u64)> = BTreeMap::new();
    for (data, name) in recording.takes() {
        let question = questions
            .questions
            .iter()
            .find(|question| question.id == name)
            .ok_or_else(|| format!("the recording has a question the scenario has not: {name}"))?;
        let truth = question
            .answer
            .get(&data)
            .ok_or_else(|| format!("{name} states no answer for {data}"))?;
        for way in Way::ALL {
            let tally = tallies.entry(way).or_default();
            let shown: Value =
                scenario::read(&replay_of(out, &data, &name, way).join("shown.json"))?;
            let pictures = shown["pictures"].as_array().map_or(0, Vec::len);
            let mut right_here = 0;
            for run in 1..=runs {
                let answer: Answer =
                    scenario::read(&answer_of(out, &data, &name, way, run).join("answer.json"))?;
                let verdict = graded(question.judge, truth, &answer.reply);
                let right = u64::from(verdict == Verdict::Right);
                right_here += right;
                tally.asked += 1;
                tally.right += right;
                tally.no_answer += u64::from(verdict == Verdict::NoAnswer);
                if question.needs_picture {
                    tally.needs_asked += 1;
                    tally.needs_right += right;
                } else {
                    tally.free_asked += 1;
                    tally.free_right += right;
                }
                tally.pictures += u64::try_from(pictures).unwrap_or(u64::MAX);
                tally.prompt += answer.usage.prompt;
                tally.completion += answer.usage.completion;
                tally.cost += answer.usage.cost;
                tally.tools += u64::try_from(answer.tools.len()).unwrap_or(u64::MAX);
            }
            tally.instances += 1;
            tally.always_right += u64::from(right_here == runs);
            let cell = by_question.entry((way, name.clone())).or_default();
            cell.0 += right_here;
            cell.1 += runs;
        }
    }
    let blind = tallies.get(&Way::Blind).copied().unwrap_or_default();
    let mut readings = Vec::new();
    let mut page = format!(
        "# {} 第 {} 版\n\n录制件 `{}` · 内核 {} · 型号 `{}` · 每题 {} 遍 · {} 个题目实例{}\n\n",
        about.id,
        about.version,
        &recording.manifest.recording[..16],
        stamp.kernel,
        model,
        runs,
        blind.instances,
        said_knobs(&stamp.knobs),
    );
    page.push_str("| 做法 | pass@1 | 每遍都对（pass^k） | 要图的题 | 不要图的题 | 每题图数 | 输入 token | 输出 token | 工具调用 | 每题花费（美元） | 没按格式答 |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n");
    for way in Way::ALL {
        let tally = tallies.get(&way).copied().unwrap_or_default();
        let values = [
            ("right", share(tally.right, tally.asked)),
            ("always-right", share(tally.always_right, tally.instances)),
            (
                "right-needs-picture",
                share(tally.needs_right, tally.needs_asked),
            ),
            (
                "right-no-picture-needed",
                share(tally.free_right, tally.free_asked),
            ),
            ("pictures-per-question", share(tally.pictures, tally.asked)),
            (
                "prompt-tokens-per-question",
                share(tally.prompt, tally.asked),
            ),
            (
                "completion-tokens-per-question",
                share(tally.completion, tally.asked),
            ),
            ("tool-calls-per-question", share(tally.tools, tally.asked)),
            ("dollars-per-question", per(tally.cost, tally.asked)),
            ("no-answer", whole(tally.no_answer)),
        ];
        for (what, value) in values {
            readings.push(Reading {
                stamp: stamp.clone(),
                way: way.name(),
                what,
                value,
            });
        }
        let _ = writeln!(
            page,
            "| {} | {} | {} | {} | {} | {:.2} | {:.0} | {:.0} | {:.2} | {:.5} | {} |",
            way.name(),
            percent(values[0].1),
            percent(values[1].1),
            percent(values[2].1),
            percent(values[3].1),
            values[4].1,
            values[5].1,
            values[6].1,
            values[7].1,
            values[8].1,
            tally.no_answer,
        );
    }
    page.push_str("\n对着「不看」（blind）：\n\n| 做法 | 多对（百分点） | 每题多花（美元） | 每多花一美分多对（百分点） |\n| --- | --- | --- | --- |\n");
    for way in Way::ALL.into_iter().filter(|way| *way != Way::Blind) {
        let tally = tallies.get(&way).copied().unwrap_or_default();
        let gained = (share(tally.right, tally.asked) - share(blind.right, blind.asked)) * 100.0;
        let spent = per(tally.cost, tally.asked) - per(blind.cost, blind.asked);
        let worth = if spent > 0.0 {
            format!("{:.1}", gained / (spent * 100.0))
        } else {
            "不适用".to_owned()
        };
        readings.push(Reading {
            stamp: stamp.clone(),
            way: way.name(),
            what: "points-over-blind",
            value: gained,
        });
        readings.push(Reading {
            stamp: stamp.clone(),
            way: way.name(),
            what: "dollars-over-blind",
            value: spent,
        });
        let _ = writeln!(
            page,
            "| {} | {gained:+.0} | {spent:+.5} | {worth} |",
            way.name()
        );
    }
    page.push_str("\n预测与结果（每格：答对的遍数／问的遍数；与预测不一样的标出）：\n\n| 做法 | 题 | 预测 | 结果 | |\n| --- | --- | --- | --- | --- |\n");
    let mut surprises = 0;
    for ((way, question), (right, asked)) in &by_question {
        let predicted = prediction
            .ways
            .get(way.name())
            .and_then(|cells| cells.get(question))
            .copied();
        let mostly = right * 2 > *asked;
        let differs = predicted.is_some_and(|predicted| predicted != mostly);
        surprises += u64::from(differs);
        let _ = writeln!(
            page,
            "| {} | {question} | {} | {right}/{asked} | {} |",
            way.name(),
            match predicted {
                Some(true) => "对",
                Some(false) => "错",
                None => "没写",
            },
            if differs { "与预测不同" } else { "" },
        );
    }
    let _ = writeln!(page, "\n与预测不同的格：{surprises} 个。");
    let json = serde_json::to_string_pretty(&readings).map_err(|error| error.to_string())?;
    fs::write(out.join("readings.json"), json).map_err(|error| error.to_string())?;
    fs::write(out.join("report.md"), &page).map_err(|error| error.to_string())?;
    Ok(page)
}
