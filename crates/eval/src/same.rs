//! Whether two runs of the same recording are the same, but for what the model answered.

use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
};

/// The parts of a run that do not depend on what the model answered.
const COMPARED: [&str; 2] = ["recording", "replay"];

fn files(root: &Path, under: &Path, into: &mut BTreeMap<PathBuf, Vec<u8>>) -> Result<(), String> {
    let entries = fs::read_dir(under).map_err(|error| format!("{}: {error}", under.display()))?;
    for entry in entries {
        let path = entry.map_err(|error| error.to_string())?.path();
        if path.is_dir() {
            files(root, &path, into)?;
        } else {
            let bytes = fs::read(&path).map_err(|error| format!("{}: {error}", path.display()))?;
            into.insert(path.strip_prefix(root).unwrap_or(&path).to_owned(), bytes);
        }
    }
    Ok(())
}

/// What two runs differ in.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Compared {
    /// How many files were compared.
    pub files: usize,
    /// The files that are in one run alone, or differ.
    pub differing: Vec<PathBuf>,
}

/// Compares two runs byte for byte, in everything that does not depend on the model's answers.
///
/// # Errors
///
/// When a directory of either run cannot be read.
pub fn compared(one: &Path, other: &Path) -> Result<Compared, String> {
    let mut sides = [BTreeMap::new(), BTreeMap::new()];
    for (root, side) in [one, other].into_iter().zip(&mut sides) {
        for part in COMPARED {
            files(root, &root.join(part), side)?;
        }
    }
    let [one, other] = sides;
    let mut names: Vec<&PathBuf> = one.keys().chain(other.keys()).collect();
    names.sort();
    names.dedup();
    Ok(Compared {
        files: names.len(),
        differing: names
            .into_iter()
            .filter(|name| one.get(*name) != other.get(*name))
            .cloned()
            .collect(),
    })
}
