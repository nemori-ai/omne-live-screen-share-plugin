//! The list of scenarios, checked against what the benchmark is asked to hold.

use std::{
    collections::{BTreeMap, BTreeSet},
    fmt::Write as _,
    fs,
    path::Path,
};

use crate::scenario::{About, Prediction, Questions, Script, read};

/// The five domains, by the name a scenario gives its own.
pub const DOMAINS: [&str; 5] = ["shopping", "health", "office", "coding", "design"];
/// The three tiers a benchmark scenario is at.
pub const TIERS: [&str; 3] = ["easy", "middle", "hard"];
/// The four tiers a Benchmark v2 scenario may sit at after empirical IRT calibration.
pub const TIERS_V2: [&str; 4] = ["easy", "middle", "hard", "extreme"];
/// How many scenarios the benchmark holds of each domain and tier.
pub const EACH: usize = 3;
/// How many scenarios Benchmark v2 holds per domain, and how many controls sit beside them.
pub const EACH_DOMAIN_V2: usize = 3;
/// How many controls Benchmark v2 holds (one per domain).
pub const CONTROLS_V2: usize = 5;
/// The numbers the benchmark takes of each domain and tier; the rest are spares.
pub const TAKEN: [&str; EACH] = ["1", "2", "3"];
/// How many questions a benchmark scenario asks.
pub const QUESTIONS: usize = 4;
/// How many pieces of data each question is asked over.
pub const DATA: usize = 3;
/// How many controls there are beside the benchmark.
pub const CONTROLS: usize = 25;
/// The ways a prediction must speak for.
pub const WAYS: [&str; 5] = ["blind", "words", "lean", "full", "every"];

/// Everything one scenario says of itself.
#[derive(Debug, Clone)]
pub struct Listed {
    /// What it says it is.
    pub about: About,
    /// What it asks.
    pub questions: Questions,
    /// How it is played, and over which pieces of data.
    pub script: Script,
    /// What its author wrote down before its first run.
    pub prediction: Prediction,
}

impl Listed {
    /// Whether it is a control rather than one of the benchmark's own.
    #[must_use]
    pub fn control(&self) -> bool {
        self.about.tier == "control"
    }

    /// Whether the benchmark takes it, or holds it as a spare.
    #[must_use]
    pub fn taken(&self) -> bool {
        !self.control()
            && self
                .about
                .id
                .rsplit('-')
                .next()
                .is_some_and(|number| TAKEN.contains(&number))
    }
}

/// One thing the benchmark is asked to hold, and the scenario that does not.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct Fault {
    /// What is asked.
    pub clause: &'static str,
    /// Which scenario breaks it, or `the list` when it is a count over all of them.
    pub whose: String,
    /// What is there instead.
    pub found: String,
}

const WHOLE: &str = "the list";

fn fault(clause: &'static str, whose: &str, found: String) -> Fault {
    Fault {
        clause,
        whose: whose.to_owned(),
        found,
    }
}

/// How many of these scenarios are of this domain and tier.
fn counted(listed: &[Listed], domain: &str, tier: &str) -> usize {
    listed
        .iter()
        .filter(|one| one.taken() && one.about.domain == domain && one.about.tier == tier)
        .count()
}

/// The counts the benchmark is asked for: how many in all, how many a domain, how many a tier, how many controls.
fn counts(listed: &[Listed], faults: &mut Vec<Fault>) {
    let taken = listed.iter().filter(|one| one.taken()).count();
    let want = DOMAINS.len() * TIERS.len() * EACH;
    if taken != want {
        faults.push(fault(
            "the benchmark holds forty-five scenarios",
            WHOLE,
            format!("{taken}"),
        ));
    }
    let controls = listed.iter().filter(|one| one.control()).count();
    if controls != CONTROLS {
        faults.push(fault(
            "there are twenty-five controls beside them",
            WHOLE,
            format!("{controls}"),
        ));
    }
    for domain in DOMAINS {
        let of_domain = TIERS
            .iter()
            .map(|tier| counted(listed, domain, tier))
            .sum::<usize>();
        if of_domain != TIERS.len() * EACH {
            faults.push(fault(
                "each domain gives nine",
                domain,
                format!("{of_domain}"),
            ));
        }
        for tier in TIERS {
            let here = counted(listed, domain, tier);
            if here != EACH {
                faults.push(fault(
                    "each domain gives three of each tier",
                    &format!("{domain}-{tier}"),
                    format!("{here}"),
                ));
            }
        }
    }
    let strange: BTreeSet<&str> = listed
        .iter()
        .filter(|one| !one.control())
        .map(|one| one.about.domain.as_str())
        .filter(|domain| !DOMAINS.contains(domain))
        .collect();
    for domain in strange {
        faults.push(fault(
            "every scenario is of one of the five domains",
            domain,
            "no domain of the benchmark".to_owned(),
        ));
    }
}

/// What this scenario asks, over which pieces of data, and whether a take plays each question.
fn asking_with(
    one: &Listed,
    control_questions: usize,
    clause: &'static str,
    faults: &mut Vec<Fault>,
) {
    let id = &one.about.id;
    let wanted = if one.control() {
        control_questions
    } else {
        QUESTIONS
    };
    if one.questions.questions.len() != wanted {
        faults.push(fault(
            clause,
            id,
            format!("{}", one.questions.questions.len()),
        ));
    }
    let data: BTreeSet<&str> = one
        .script
        .data
        .iter()
        .map(|each| each.id.as_str())
        .collect();
    if data.len() != DATA {
        faults.push(fault(
            "each question is asked over three pieces of data",
            id,
            format!("{} pieces", data.len()),
        ));
    }
    for question in &one.questions.questions {
        let answered: BTreeSet<&str> = question.answer.keys().map(String::as_str).collect();
        if answered != data {
            faults.push(fault(
                "each question states its answer for every piece of data",
                &format!("{id}/{}", question.id),
                format!("for {}", answered.len()),
            ));
        }
    }
    let played: BTreeSet<&str> = one
        .script
        .takes
        .iter()
        .map(|take| take.question.as_str())
        .collect();
    for question in &one.questions.questions {
        if !played.contains(question.id.as_str()) {
            faults.push(fault(
                "the script plays every question",
                &format!("{id}/{}", question.id),
                "no take".to_owned(),
            ));
        }
    }
}

fn asking(one: &Listed, faults: &mut Vec<Fault>) {
    asking_with(
        one,
        10,
        "a scenario asks four questions, a control ten",
        faults,
    );
}

/// Every name a take's words are filled from, and whether every piece of data carries it.
fn filling(one: &Listed, faults: &mut Vec<Fault>) {
    for take in &one.script.takes {
        let said = take.events.iter().filter_map(|event| event.say.as_deref());
        for name in said.flat_map(placeholders) {
            for piece in &one.script.data {
                if !piece.fields.contains_key(name) {
                    faults.push(fault(
                        "the words of a take are filled from a field every piece of data carries",
                        &format!("{}/{}", one.about.id, take.question),
                        format!("`{{{name}}}` is not in `{}`", piece.id),
                    ));
                }
            }
        }
    }
}

/// The names in braces in a line of words, each once.
fn placeholders(said: &str) -> BTreeSet<&str> {
    said.split('{')
        .skip(1)
        .filter_map(|rest| rest.split_once('}'))
        .map(|(name, _)| name)
        .filter(|name| {
            !name.is_empty()
                && name
                    .chars()
                    .all(|each| each.is_ascii_alphabetic() || each == '_')
        })
        .collect()
}

/// Whether this scenario names where its data is from, with an address the data can be fetched from again.
#[must_use]
pub fn named(one: &Listed) -> bool {
    one.about
        .source
        .as_ref()
        .is_some_and(|source| source.to_string().contains("http"))
}

/// Where this scenario's arena and data come from, and at which of the three layers.
fn sourcing(one: &Listed, faults: &mut Vec<Fault>) {
    let id = &one.about.id;
    if !(1..=3).contains(&one.about.layer) {
        faults.push(fault(
            "a scenario says which of the three layers it is at",
            id,
            format!("layer {}", one.about.layer),
        ));
    }
    for (what, text) in [
        ("its data", &one.about.data),
        ("its licence", &one.about.licence),
    ] {
        if text.trim().is_empty() {
            faults.push(fault(
                "a scenario says where its data is from and under which licence",
                id,
                format!("{what} is blank"),
            ));
        }
    }
    let named = named(one);
    if one.about.layer == 3 && !named {
        faults.push(fault(
            "data of the third layer names the generator or catalogue it is from",
            id,
            format!("`{}`, with no address to fetch it from", one.about.data),
        ));
    }
    if one.about.domain == "design" && !named {
        faults.push(fault(
            "a design question asks only what the design data gives or people marked",
            id,
            "nothing named to take an answer from".to_owned(),
        ));
    }
}

/// What the author wrote down of this scenario before its first run.
fn predicting(one: &Listed, faults: &mut Vec<Fault>) {
    let id = &one.about.id;
    for way in WAYS {
        let Some(said) = one.prediction.ways.get(way) else {
            faults.push(fault(
                "a prediction speaks for every way",
                id,
                format!("none for `{way}`"),
            ));
            continue;
        };
        for question in &one.questions.questions {
            if !said.contains_key(&question.id) {
                faults.push(fault(
                    "a prediction speaks for every question of every way",
                    &format!("{id}/{}", question.id),
                    format!("none under `{way}`"),
                ));
            }
        }
    }
    for question in &one.questions.questions {
        let under = |way: &str| {
            one.prediction
                .ways
                .get(way)
                .and_then(|said| said.get(&question.id))
                .copied()
        };
        let whose = format!("{id}/{}", question.id);
        if question.needs_picture && under("blind") == Some(true) {
            faults.push(fault(
                "a question that needs the picture is not answered by listening alone",
                &whose,
                "blind answers it right".to_owned(),
            ));
        }
    }
}

/// Whether a style may be injected to still what moves is a property of the arena's pages, not of one scenario:
/// the scenarios of one arena must say the same, or the odd one out fails on a page that forbids it.
fn freezing(listed: &[Listed], faults: &mut Vec<Fault>) {
    let mut said: BTreeMap<&str, (bool, &str)> = BTreeMap::new();
    for one in listed {
        let arena = one.about.arena.as_str();
        let Some((freeze, whose)) = said.get(arena).copied() else {
            said.insert(arena, (one.script.freeze, one.about.id.as_str()));
            continue;
        };
        if one.script.freeze != freeze {
            faults.push(fault(
                "the scenarios of one arena agree on whether a style may be injected",
                &one.about.id,
                format!(
                    "freeze {}, while {whose} of the same arena says {freeze}",
                    one.script.freeze
                ),
            ));
        }
    }
}

/// Everything the benchmark is asked to hold, over the scenarios given.
#[must_use]
pub fn faults(listed: &[Listed]) -> Vec<Fault> {
    let mut faults = Vec::new();
    counts(listed, &mut faults);
    freezing(listed, &mut faults);
    for one in listed {
        asking(one, &mut faults);
        filling(one, &mut faults);
        sourcing(one, &mut faults);
        predicting(one, &mut faults);
    }
    faults.sort();
    faults
}

/// What the list holds, as a table of the benchmark's own and a line for the rest.
#[must_use]
pub fn table(listed: &[Listed]) -> String {
    let mut said = String::from(
        "| domain | easy | middle | hard | layers | spares |\n|---|---|---|---|---|---|\n",
    );
    for domain in DOMAINS {
        let layers: BTreeSet<u32> = listed
            .iter()
            .filter(|one| one.taken() && one.about.domain == domain)
            .map(|one| one.about.layer)
            .collect();
        let spares = listed
            .iter()
            .filter(|one| !one.control() && !one.taken() && one.about.domain == domain)
            .count();
        let of = |tier: &str| counted(listed, domain, tier);
        let layers = layers
            .iter()
            .map(u32::to_string)
            .collect::<Vec<_>>()
            .join(", ");
        let _ = writeln!(
            said,
            "| {domain} | {} | {} | {} | {layers} | {spares} |",
            of("easy"),
            of("middle"),
            of("hard"),
        );
    }
    let questions: usize = listed
        .iter()
        .filter(|one| one.taken())
        .map(|one| one.questions.questions.len() * DATA)
        .sum();
    let controls = listed.iter().filter(|one| one.control()).count();
    let _ = writeln!(
        said,
        "\n{} scenarios taken, {} asked questions in all, {controls} controls, {} spares",
        listed.iter().filter(|one| one.taken()).count(),
        questions,
        listed
            .iter()
            .filter(|one| !one.control() && !one.taken())
            .count(),
    );
    said
}

/// Every scenario of a directory, in the order of their names.
///
/// # Errors
///
/// When a scenario's own files cannot be read or are not of the shape a scenario has.
pub fn listed(dir: &Path) -> Result<Vec<Listed>, String> {
    let mut names = BTreeMap::new();
    for found in fs::read_dir(dir).map_err(|error| format!("{}: {error}", dir.display()))? {
        let at = found
            .map_err(|error| format!("{}: {error}", dir.display()))?
            .path();
        if at.join("about.json").exists() {
            names.insert(
                at.file_name()
                    .map(|name| name.to_string_lossy().into_owned())
                    .unwrap_or_default(),
                at,
            );
        }
    }
    names
        .into_values()
        .map(|at| {
            Ok(Listed {
                about: read(&at.join("about.json"))?,
                questions: read(&at.join("questions.json"))?,
                script: read(&at.join("script.json"))?,
                prediction: read(&at.join("prediction.json"))?,
            })
        })
        .collect()
}

/// Everything Benchmark v2 is asked to hold, over the scenarios given.
#[must_use]
pub fn faults_v2(listed: &[Listed]) -> Vec<Fault> {
    let mut faults = Vec::new();
    let taken = listed.iter().filter(|one| one.taken()).count();
    let want = DOMAINS.len() * EACH_DOMAIN_V2;
    if taken != want {
        faults.push(fault(
            "benchmark v2 holds fifteen scenarios",
            WHOLE,
            format!("{taken}"),
        ));
    }
    let controls = listed.iter().filter(|one| one.control()).count();
    if controls != CONTROLS_V2 {
        faults.push(fault(
            "there are five controls beside them",
            WHOLE,
            format!("{controls}"),
        ));
    }
    for domain in DOMAINS {
        let of_domain = TIERS_V2
            .iter()
            .map(|tier| counted(listed, domain, tier))
            .sum::<usize>();
        if of_domain != EACH_DOMAIN_V2 {
            faults.push(fault(
                "each domain gives three in benchmark v2",
                domain,
                format!("{of_domain}"),
            ));
        }
    }
    for one in listed.iter().filter(|one| !one.control()) {
        if !DOMAINS.contains(&one.about.domain.as_str()) {
            faults.push(fault(
                "every scenario is of one of the five domains",
                &one.about.domain,
                "no domain of the benchmark".to_owned(),
            ));
        }
        if !TIERS_V2.contains(&one.about.tier.as_str()) {
            faults.push(fault(
                "every scenario sits at an empirical benchmark v2 tier",
                &one.about.id,
                one.about.tier.clone(),
            ));
        }
    }
    freezing(listed, &mut faults);
    for one in listed {
        asking_with(
            one,
            QUESTIONS,
            "every benchmark v2 scenario and control asks four questions",
            &mut faults,
        );
        filling(one, &mut faults);
        sourcing(one, &mut faults);
        predicting(one, &mut faults);
    }
    faults.sort();
    faults
}

/// What a Benchmark v2 list holds, including empirical `extreme` scenarios.
#[must_use]
pub fn table_v2(listed: &[Listed]) -> String {
    let mut said = String::from(
        "| domain | easy | middle | hard | extreme | layers | controls |\n|---|---|---|---|---|---|---|\n",
    );
    for domain in DOMAINS {
        let layers: BTreeSet<u32> = listed
            .iter()
            .filter(|one| one.taken() && one.about.domain == domain)
            .map(|one| one.about.layer)
            .collect();
        let controls = listed
            .iter()
            .filter(|one| one.control() && one.about.domain == domain)
            .count();
        let of = |tier: &str| counted(listed, domain, tier);
        let layers = layers
            .iter()
            .map(u32::to_string)
            .collect::<Vec<_>>()
            .join(", ");
        let _ = writeln!(
            said,
            "| {domain} | {} | {} | {} | {} | {layers} | {controls} |",
            of("easy"),
            of("middle"),
            of("hard"),
            of("extreme"),
        );
    }
    let questions: usize = listed
        .iter()
        .map(|one| one.questions.questions.len() * DATA)
        .sum();
    let controls = listed.iter().filter(|one| one.control()).count();
    let _ = writeln!(
        said,
        "\n{} scenarios taken, {controls} controls, {questions} asked questions in all",
        listed.iter().filter(|one| one.taken()).count(),
    );
    said
}

/// The list of a directory, checked.
///
/// # Errors
///
/// When a scenario cannot be read, or the list is not what the benchmark is asked to hold; the error holds the
/// table and every fault.
pub fn checked(dir: &Path) -> Result<String, String> {
    let listed = listed(dir)?;
    let is_v2 = !listed.is_empty() && listed.iter().all(|one| one.about.id.contains("-v2-"));
    let (table, faults) = if is_v2 {
        (table_v2(&listed), faults_v2(&listed))
    } else {
        (table(&listed), faults(&listed))
    };
    if faults.is_empty() {
        return Ok(format!(
            "{table}\nnothing missing: every clause of C17 holds\n"
        ));
    }
    let mut said = table;
    let _ = writeln!(said, "\n{} faults:", faults.len());
    let mut clause = "";
    for found in &faults {
        if found.clause != clause {
            clause = found.clause;
            let _ = writeln!(said, "\n{clause}");
        }
        let _ = writeln!(said, "  {}: {}", found.whose, found.found);
    }
    Err(said)
}
