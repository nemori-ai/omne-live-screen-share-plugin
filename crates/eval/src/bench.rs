//! The whole benchmark: every scenario graded, the readings of the replay layer, and the report they go in.

use std::fmt::Write as _;
use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
    time::Instant,
};

use screen_kernel::{kernel::Effect, params::Params, replay};
use serde::Serialize;
use serde_json::Value;

use crate::{
    checking,
    grade::{Verdict, graded},
    model::Answer,
    recording::Recording,
    report,
    run::{answer_of, recording_of, replay_of},
    scenario::{self, About, Questions},
    stats::{Cluster, Stands, interval, smallest_told_apart, stands},
    way::Way,
};

/// How far apart two ways may be on the same questions and still be called as good as each other.
pub const MARGIN: f64 = 0.03;
/// The seed every interval of a report is drawn with, so a report can be made again.
pub const SEED: u32 = 20_261_210;

/// What one question, under one way, in one run, came to.
#[derive(Debug, Clone)]
pub struct One {
    /// Which scenario it belongs to.
    pub scenario: String,
    /// Its domain and tier.
    pub domain: String,
    /// Easy, middle, hard or control.
    pub tier: String,
    /// The piece of data and the question.
    pub instance: String,
    /// Whether the answer was right.
    pub right: bool,
    /// Whether no answer was stated in the form asked for.
    pub no_answer: bool,
    /// Whether the scenario says the answer is only on the screen.
    pub needs_picture: bool,
    /// How many pictures it was shown.
    pub pictures: usize,
    /// How many bytes those pictures were.
    pub bytes: usize,
    /// Tokens read.
    pub prompt: u64,
    /// Tokens written.
    pub completion: u64,
    /// Of those, tokens of thinking.
    pub reasoning: u64,
    /// What it cost.
    pub cost: f64,
    /// How many requests it took.
    pub steps: u64,
    /// How many tools it called.
    pub tools: usize,
}

/// Everything one run of the benchmark came to.
#[derive(Debug, Default)]
pub struct Found {
    /// Every question, under every way, in every run.
    pub each: BTreeMap<Way, Vec<One>>,
    /// Which scenarios were read.
    pub scenarios: Vec<String>,
    /// Scenarios that could not be read, and why.
    pub missing: Vec<String>,
    /// How long the kernel took per frame, in microseconds.
    pub per_frame_us: f64,
    /// How long it took per screen kept, in microseconds.
    pub per_kept_us: f64,
    /// Of the screens the script changed something at, how many the kernel kept.
    pub kept_of_changes: (usize, usize),
    /// The same, for keeping as many screens at random.
    pub kept_at_random: (usize, usize),
    /// Blind questions answered as though the screen had been seen.
    pub stale: (usize, usize),
}

fn tier_of(about: &About) -> String {
    about.tier.clone()
}

/// Reads one scenario's run and adds what it came to.
fn one_scenario(at: &Path, out: &Path, runs: u64, found: &mut Found) -> Result<(), String> {
    let about: About = scenario::read(&at.join("about.json"))?;
    let questions: Questions = scenario::read(&at.join("questions.json"))?;
    let recording = Recording::open(&recording_of(out))?;
    for (data, name) in recording.takes() {
        let question = questions
            .questions
            .iter()
            .find(|each| each.id == name)
            .ok_or_else(|| format!("{}: no question {name}", about.id))?;
        let truth = question
            .answer
            .get(&data)
            .ok_or_else(|| format!("{}: {name} states no answer for {data}", about.id))?;
        for way in Way::asked() {
            let shown: Value =
                scenario::read(&replay_of(out, &data, &name, way).join("shown.json"))?;
            let pictures = shown["pictures"].as_array().map_or(0, Vec::len);
            let bytes = shown["pictures"].as_array().map_or(0, |all| {
                all.iter()
                    .filter_map(|one| one["bytes"].as_u64())
                    .sum::<u64>()
            });
            for run in 1..=runs {
                let answer: Answer =
                    scenario::read(&answer_of(out, &data, &name, way, run).join("answer.json"))?;
                let verdict = graded(question.judge, truth, &answer.reply);
                found.each.entry(way).or_default().push(One {
                    scenario: about.id.clone(),
                    domain: about.domain.clone(),
                    tier: tier_of(&about),
                    instance: format!("{data}/{name}/{run}"),
                    right: verdict == Verdict::Right,
                    no_answer: verdict == Verdict::NoAnswer,
                    needs_picture: question.needs_picture,
                    pictures,
                    bytes: usize::try_from(bytes).unwrap_or(usize::MAX),
                    prompt: answer.usage.prompt,
                    completion: answer.usage.completion,
                    reasoning: answer.usage.reasoning,
                    cost: answer.usage.cost,
                    steps: answer.steps,
                    tools: answer.tools.len(),
                });
                if about.tier == "control" && name.starts_with("blind") {
                    found.stale.1 += 1;
                    if verdict != Verdict::Right && !answer.reply.is_empty() {
                        found.stale.0 += 1;
                    }
                }
            }
        }
    }
    Ok(())
}

/// How long the kernel takes, and which screens it keeps against what the script changed.
fn kernel_readings(at: &Path, out: &Path, found: &mut Found) -> Result<(), String> {
    let recording = Recording::open(&recording_of(out))?;
    let script: Value = scenario::read(&at.join("script.json"))?;
    for (data, name) in recording.takes() {
        let (_take, clip) = recording.take(&data, &name)?;
        let frames = clip
            .lines()
            .filter(|line| line.starts_with("frame "))
            .count();
        let started = Instant::now();
        let effects = replay::run(&clip, Params::LEAN, &|name| recording.frame(name))
            .map_err(|error| error.to_string())?;
        let took = started.elapsed().as_micros();
        let kept: Vec<u64> = effects
            .iter()
            .filter_map(|effect| match effect {
                Effect::Keep(one) => Some(one.shot.kept_at.0),
                _ => None,
            })
            .collect();
        #[expect(
            clippy::cast_precision_loss,
            clippy::as_conversions,
            reason = "counts far below 2^52"
        )]
        let (frames_f, kept_f, took_f) =
            (frames.max(1) as f64, kept.len().max(1) as f64, took as f64);
        found.per_frame_us = found.per_frame_us.max(took_f / frames_f);
        found.per_kept_us = found.per_kept_us.max(took_f / kept_f);
        // What the script changed: the moments it scrolled, clicked or opened another page.
        let moments: Vec<u64> = script["takes"]
            .as_array()
            .into_iter()
            .flatten()
            .filter(|take| take["question"].as_str() == Some(name.as_str()))
            .flat_map(|take| take["events"].as_array().into_iter().flatten())
            .filter(|event| {
                ["scroll", "click", "open"]
                    .iter()
                    .any(|what| event.get(*what).is_some())
            })
            .filter_map(|event| event["at"].as_u64())
            .collect();
        for moment in &moments {
            found.kept_of_changes.1 += 1;
            if kept.iter().any(|at| at.abs_diff(*moment) <= 2_000) {
                found.kept_of_changes.0 += 1;
            }
        }
        // The control: as many screens, spread evenly over the take, instead of picked.
        let last = clip
            .lines()
            .filter_map(|line| {
                line.strip_prefix("frame ")?
                    .split(' ')
                    .nth(1)?
                    .parse::<u64>()
                    .ok()
            })
            .max()
            .unwrap_or(0);
        for moment in &moments {
            found.kept_at_random.1 += 1;
            let evenly: Vec<u64> = (0..kept.len())
                .map(|at| {
                    let many = u64::try_from(kept.len().max(1)).unwrap_or(1);
                    last * (u64::try_from(at).unwrap_or(0) * 2 + 1) / (many * 2)
                })
                .collect();
            if evenly.iter().any(|at| at.abs_diff(*moment) <= 2_000) {
                found.kept_at_random.0 += 1;
            }
        }
    }
    Ok(())
}

/// Reads every scenario of a benchmark run.
///
/// # Errors
///
/// When a scenario's own files cannot be read. A scenario whose run is not there is counted as missing, not an error.
pub fn read_all(scenarios: &Path, bench: &Path, runs: u64) -> Result<Found, String> {
    let mut found = Found::default();
    let mut names: Vec<String> = fs::read_dir(scenarios)
        .map_err(|error| format!("{}: {error}", scenarios.display()))?
        .filter_map(|entry| Some(entry.ok()?.file_name().to_string_lossy().into_owned()))
        .collect();
    names.sort();
    for name in names {
        let at = scenarios.join(&name);
        let out = bench.join(&name);
        if !at.join("about.json").exists() {
            continue;
        }
        if !out.join("recording").exists() {
            found.missing.push(format!("{name}: not run"));
            continue;
        }
        match one_scenario(&at, &out, runs, &mut found) {
            Ok(()) => {
                kernel_readings(&at, &out, &mut found)?;
                found.scenarios.push(name);
            }
            Err(why) => found.missing.push(format!("{name}: {why}")),
        }
    }
    Ok(found)
}

fn share(part: usize, whole: usize) -> f64 {
    if whole == 0 {
        return f64::NAN;
    }
    #[expect(
        clippy::cast_precision_loss,
        clippy::as_conversions,
        reason = "counts far below 2^52"
    )]
    let (part, whole) = (part as f64, whole as f64);
    part / whole
}

/// The paired differences of one way against another, clustered by scenario.
#[must_use]
pub fn against(found: &Found, way: Way, other: Way, only: &dyn Fn(&One) -> bool) -> Vec<Cluster> {
    let mine: BTreeMap<(String, String), &One> = found
        .each
        .get(&way)
        .into_iter()
        .flatten()
        .filter(|one| only(one))
        .map(|one| ((one.scenario.clone(), one.instance.clone()), one))
        .collect();
    let mut by: BTreeMap<String, Vec<f64>> = BTreeMap::new();
    for theirs in found.each.get(&other).into_iter().flatten() {
        let Some(ours) = mine.get(&(theirs.scenario.clone(), theirs.instance.clone())) else {
            continue;
        };
        by.entry(theirs.scenario.clone())
            .or_default()
            .push(f64::from(u8::from(ours.right)) - f64::from(u8::from(theirs.right)));
    }
    by.into_iter()
        .map(|(of, differences)| Cluster { of, differences })
        .collect()
}

/// Which questions a slice of a report is of.
type Only = Box<dyn Fn(&One) -> bool>;

/// One line of the readings a report carries.
#[derive(Debug, Clone, Serialize)]
pub struct Reading {
    /// Which metric of the design it is.
    pub metric: &'static str,
    /// Which way of working, or "all".
    pub way: &'static str,
    /// Which slice: "all", a domain or a tier.
    pub slice: String,
    /// The value.
    pub value: f64,
    /// How many questions it is of.
    pub questions: usize,
}

fn tally(
    found: &Found,
    way: Way,
    only: &dyn Fn(&One) -> bool,
) -> (usize, usize, usize, f64, f64, f64, f64, f64) {
    let mine: Vec<&One> = found
        .each
        .get(&way)
        .into_iter()
        .flatten()
        .filter(|one| only(one))
        .collect();
    let right = mine.iter().filter(|one| one.right).count();
    let none = mine.iter().filter(|one| one.no_answer).count();
    let sum = |pick: &dyn Fn(&One) -> f64| mine.iter().map(|one| pick(one)).sum::<f64>();
    #[expect(
        clippy::cast_precision_loss,
        clippy::as_conversions,
        reason = "counts far below 2^52"
    )]
    let many = mine.len().max(1) as f64;
    (
        mine.len(),
        right,
        none,
        sum(&|one| {
            #[expect(
                clippy::cast_precision_loss,
                clippy::as_conversions,
                reason = "counts far below 2^52"
            )]
            let pictures = one.pictures as f64;
            pictures
        }) / many,
        sum(&|one| {
            #[expect(
                clippy::cast_precision_loss,
                clippy::as_conversions,
                reason = "counts far below 2^52"
            )]
            let prompt = one.prompt as f64;
            prompt
        }) / many,
        sum(&|one| one.cost) / many,
        sum(&|one| {
            #[expect(
                clippy::cast_precision_loss,
                clippy::as_conversions,
                reason = "counts far below 2^52"
            )]
            let tools = one.tools as f64;
            tools
        }) / many,
        sum(&|one| {
            #[expect(
                clippy::cast_precision_loss,
                clippy::as_conversions,
                reason = "counts far below 2^52"
            )]
            let bytes = one.bytes as f64;
            bytes
        }) / many,
    )
}

/// How many tokens of thinking a question of a way took, on average.
fn thought(found: &Found, way: Way) -> f64 {
    let mine = found.each.get(&way).map_or(&[][..], Vec::as_slice);
    let sum: u64 = mine.iter().map(|one| one.reasoning).sum();
    #[expect(
        clippy::cast_precision_loss,
        clippy::as_conversions,
        reason = "counts far below 2^52"
    )]
    let mean = sum as f64 / mine.len().max(1) as f64;
    mean
}

/// Every question of a way, grouped by what was asked, to say whether all three runs agreed.
fn always_right(found: &Found, way: Way, only: &dyn Fn(&One) -> bool) -> (usize, usize) {
    let mut by: BTreeMap<(String, String), (usize, usize)> = BTreeMap::new();
    for one in found
        .each
        .get(&way)
        .into_iter()
        .flatten()
        .filter(|one| only(one))
    {
        let without_run = one
            .instance
            .rsplit_once('/')
            .map_or(one.instance.clone(), |(head, _)| head.to_owned());
        let cell = by.entry((one.scenario.clone(), without_run)).or_default();
        cell.0 += usize::from(one.right);
        cell.1 += 1;
    }
    (
        by.values().filter(|(right, runs)| right == runs).count(),
        by.len(),
    )
}

/// What a picture was worth: of the questions the lean way got right, how many its words alone also got right.
fn wasted(found: &Found) -> (usize, usize) {
    let text: BTreeMap<(String, String), bool> = found
        .each
        .get(&Way::LeanText)
        .into_iter()
        .flatten()
        .map(|one| ((one.scenario.clone(), one.instance.clone()), one.right))
        .collect();
    let mut both = 0;
    let mut with = 0;
    for one in found.each.get(&Way::Lean).into_iter().flatten() {
        if !one.right || one.pictures == 0 {
            continue;
        }
        with += 1;
        if text.get(&(one.scenario.clone(), one.instance.clone())) == Some(&true) {
            both += 1;
        }
    }
    (both, with)
}

/// Writes the report of a whole benchmark run, and the readings beside it.
///
/// # Errors
///
/// When a scenario cannot be read, or the report cannot be written.
#[expect(clippy::too_many_lines, reason = "one report, written top to bottom")]
pub fn report_all(
    scenarios: &Path,
    bench: &Path,
    model: &str,
    runs: u64,
    into: &Path,
) -> Result<String, String> {
    let found = read_all(scenarios, bench, runs)?;
    let mut readings = Vec::new();
    let mut page = String::new();
    let all = |_: &One| true;
    let say = |value: f64| {
        if value.is_nan() {
            "—".to_owned()
        } else {
            format!("{:.0}%", value * 100.0)
        }
    };
    let _ = writeln!(
        page,
        "# 看屏幕的基准：第一份报告\n\n场景 {} 个 · 型号 `{model}` · 每题 {runs} 遍 · 内核 {} · 等价门槛 ε {:.0}% · 抽样种子 {SEED}{}\n",
        found.scenarios.len(),
        screen_kernel::VERSION,
        MARGIN * 100.0,
        report::said_knobs(&crate::way::knobs()),
    );
    if !found.missing.is_empty() {
        page.push_str("没有读到的场景：\n\n");
        for why in &found.missing {
            let _ = writeln!(page, "- {why}");
        }
        page.push('\n');
    }
    page.push_str("## 五种做法\n\n| 做法 | pass@1 | 每遍都对（pass^k） | 每题图数 | 每题图的字节 | 输入 token | 工具调用 | 每题花费 | 没按格式答 | 每题思考 token |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n");
    for way in Way::asked() {
        let (many, right, none, pictures, prompt, cost, tools, bytes) = tally(&found, way, &all);
        let (all_three, cells) = always_right(&found, way, &all);
        for (metric, value) in [
            ("U1", share(right, many)),
            ("U10", share(all_three, cells)),
            ("C2", pictures),
            ("C1", prompt),
            ("C4", tools),
            ("C3", cost),
        ] {
            readings.push(Reading {
                metric,
                way: way.name(),
                slice: "all".to_owned(),
                value,
                questions: many,
            });
        }
        let _ = writeln!(
            page,
            "| {} | {} | {} | {pictures:.2} | {bytes:.0} | {prompt:.0} | {tools:.2} | {cost:.5} | {none} | {:.0} |",
            way.name(),
            say(share(right, many)),
            say(share(all_three, cells)),
            thought(&found, way),
        );
    }
    page.push_str(
        "\n`lean-text` 不是一种做法，是「图值不值」的对照：它拿「省」的那段文字，把图去掉。\n\n",
    );

    page.push_str("## 对着「不看」：多对了多少，多花了多少\n\n| 做法 | 多对（百分点） | 90% 区间 | 判定 | 每题多花（美元） | 每多花一美分多对 |\n| --- | --- | --- | --- | --- | --- |\n");
    let (blind_many, blind_right, _, _, _, blind_cost, _, _) = tally(&found, Way::Blind, &all);
    for way in Way::listed().into_iter().filter(|way| *way != Way::Blind) {
        let clusters = against(&found, way, Way::Blind, &all);
        let narrow = interval(&clusters, 0.90, SEED);
        let wide = interval(&clusters, 0.95, SEED);
        let where_it_stands = match stands(narrow, wide, MARGIN) {
            Stands::Equivalent => "相当",
            Stands::Better => "更好",
            Stands::Worse => "更差",
            Stands::Unclear => "量不准",
        };
        let (many, right, _, _, _, cost, _, _) = tally(&found, way, &all);
        let gained = (share(right, many) - share(blind_right, blind_many)) * 100.0;
        let spent = cost - blind_cost;
        readings.push(Reading {
            metric: "U5",
            way: way.name(),
            slice: "all".to_owned(),
            value: if spent > 0.0 {
                gained / (spent * 100.0)
            } else {
                f64::NAN
            },
            questions: many,
        });
        let _ = writeln!(
            page,
            "| {} | {gained:+.0} | [{:+.0}, {:+.0}] | {where_it_stands} | {spent:+.5} | {} |",
            way.name(),
            narrow.low * 100.0,
            narrow.high * 100.0,
            if spent > 0.0 {
                format!("{:.1} 个百分点", gained / (spent * 100.0))
            } else {
                "不适用".to_owned()
            },
        );
    }

    let listed = Way::listed();
    let _ = writeln!(
        page,
        "\n## 三层：全部、按档、按领域\n\n| 层 | {} | 能分辨的差 |\n| --- | {} --- |",
        listed
            .iter()
            .map(|way| way.title())
            .collect::<Vec<_>>()
            .join(" | "),
        "--- | ".repeat(listed.len()),
    );
    let mut slices: Vec<(String, Only)> = vec![("全部".to_owned(), Box::new(all))];
    let mut tiers = vec!["easy", "middle", "hard"];
    if found
        .each
        .values()
        .flatten()
        .any(|one| one.tier == "extreme")
    {
        tiers.push("extreme");
    }
    tiers.push("control");
    for tier in tiers {
        slices.push((
            format!("档 {tier}"),
            Box::new(move |one: &One| one.tier == tier),
        ));
    }
    for domain in ["shopping", "coding", "office", "health", "design"] {
        slices.push((
            format!("领域 {domain}"),
            Box::new(move |one: &One| one.domain == domain && one.tier != "control"),
        ));
    }
    for (name, only) in &slices {
        let mut cells = Vec::new();
        for way in listed.iter().copied() {
            let (many, right, ..) = tally(&found, way, only.as_ref());
            cells.push(say(share(right, many)));
            readings.push(Reading {
                metric: "U1",
                way: way.name(),
                slice: name.clone(),
                value: share(right, many),
                questions: many,
            });
        }
        let finest =
            smallest_told_apart(&against(&found, Way::Lean, Way::Blind, only.as_ref()), SEED);
        let _ = writeln!(
            page,
            "| {name} | {} | {} |",
            cells.join(" | "),
            if finest.is_nan() {
                "—".to_owned()
            } else {
                format!("{:.0} 个百分点", finest * 100.0)
            },
        );
    }

    let (both, with) = wasted(&found);
    let (kept_hit, kept_all) = found.kept_of_changes;
    let (random_hit, random_all) = found.kept_at_random;
    let (stale_wrong, stale_all) = found.stale;
    let by_tier = |way: Way, tier: &'static str| {
        let (many, right, ..) = tally(&found, way, &move |one: &One| one.tier == tier);
        share(right, many)
    };
    let ordered = |way: Way| {
        by_tier(way, "easy") >= by_tier(way, "middle")
            && by_tier(way, "middle") >= by_tier(way, "hard")
    };
    let _ = writeln!(
        page,
        "\n难度核对（C18）：「不看」易 {} 中 {} 难 {}，顺序{}；「准」易 {} 中 {} 难 {}，顺序{}。",
        say(by_tier(Way::Blind, "easy")),
        say(by_tier(Way::Blind, "middle")),
        say(by_tier(Way::Blind, "hard")),
        if ordered(Way::Blind) { "对" } else { "不对" },
        say(by_tier(Way::Full, "easy")),
        say(by_tier(Way::Full, "middle")),
        say(by_tier(Way::Full, "hard")),
        if ordered(Way::Full) { "对" } else { "不对" },
    );
    page.push_str("\n## 别的读数\n\n| 号 | 量的是什么 | 值 |\n| --- | --- | --- |\n");
    for (metric, what, value) in [
        (
            "C8",
            "白花：「省」答对且带了图的题里，去掉图也答对的比例".to_owned(),
            say(share(both, with)),
        ),
        (
            "A1",
            "留屏：脚本改过画面的那些时刻，内核在两秒内留下了屏的比例".to_owned(),
            say(share(kept_hit, kept_all)),
        ),
        (
            "A1 对照",
            "留一样多的屏、但平均摊开，碰上那些时刻的比例".to_owned(),
            say(share(random_hit, random_all)),
        ),
        (
            "A11",
            "看不了的题里，没答「不知道」的比例（拿旧画面当现在答就落在这里）".to_owned(),
            say(share(stale_wrong, stale_all)),
        ),
        (
            "P5",
            "内核每帧的耗时（微秒，最慢的一个片段）".to_owned(),
            format!("{:.0}", found.per_frame_us),
        ),
        (
            "P5 ",
            "内核每留一屏的耗时（微秒，最慢的一个片段）".to_owned(),
            format!("{:.0}", found.per_kept_us),
        ),
    ] {
        readings.push(Reading {
            metric,
            way: "all",
            slice: "all".to_owned(),
            value: f64::NAN,
            questions: 0,
        });
        let _ = writeln!(page, "| {metric} | {what} | {value} |");
    }
    page.push_str("\nP9（两种构建的产出差几处）由仓库的持续集成每次跑，值是 0。\n");

    // C17's second artefact: the record of the questions themselves, which this run is what answers.
    let records = checking::checked(&found.each);
    let (record_page, record_faults) = checking::page(&records);
    page.push('\n');
    page.push_str(&record_page);
    if record_faults.is_empty() {
        page.push_str("\n这份记录里没有说不通的题。\n");
    } else {
        let _ = writeln!(page, "\n说不通的题 {} 道：\n", record_faults.len());
        for why in &record_faults {
            let _ = writeln!(page, "- {why}");
        }
    }

    fs::create_dir_all(into).map_err(|error| format!("{}: {error}", into.display()))?;
    fs::write(into.join("README.md"), &page).map_err(|error| error.to_string())?;
    let json = serde_json::to_string_pretty(&readings).map_err(|error| error.to_string())?;
    fs::write(into.join("readings.json"), json).map_err(|error| error.to_string())?;
    let checked = serde_json::to_string_pretty(&records).map_err(|error| error.to_string())?;
    fs::write(into.join("checked.json"), checked).map_err(|error| error.to_string())?;
    Ok(page)
}

/// Where a report of a benchmark run is written: beside the runs, and under the name of the setting of the
/// knobs when one is turned, so a report of a candidate never takes the place of the report of the presets.
#[must_use]
pub fn report_into(bench: &Path) -> PathBuf {
    // A report of some of the scenes is given a name of its own with `SCREEN_EVAL_REPORT_AS`, for the same reason.
    match std::env::var("SCREEN_EVAL_REPORT_AS") {
        Ok(name) if !name.trim().is_empty() => bench.join(name.trim()),
        _ => crate::run::under(bench, "report"),
    }
}
