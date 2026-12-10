//! A recording on disk: its files are what its manifest says, or it is not used.

use std::fmt::Write as _;

use std::{
    fs,
    path::{Path, PathBuf},
};

use sha2::{Digest, Sha256};

use crate::scenario::{self, Manifest, Take};

/// The SHA-256 of some bytes, in hex.
#[must_use]
pub fn sha256(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .fold(String::new(), |mut hex, byte| {
            let _ = write!(hex, "{byte:02x}");
            hex
        })
}

/// A recording whose files were checked against its manifest.
#[derive(Debug, Clone)]
pub struct Recording {
    root: PathBuf,
    /// What it lists of itself.
    pub manifest: Manifest,
}

impl Recording {
    /// Opens a recording and checks every file it lists, and the one digest over them.
    ///
    /// # Errors
    ///
    /// When the manifest cannot be read, a file is missing or differs from its digest, or the digest of the
    /// recording is not the one over its files.
    pub fn open(root: &Path) -> Result<Self, String> {
        let manifest: Manifest = scenario::read(&root.join("manifest.json"))?;
        let mut lines = String::new();
        for (name, stated) in &manifest.files {
            let bytes = fs::read(root.join(name)).map_err(|error| format!("{name}: {error}"))?;
            let found = sha256(&bytes);
            if &found != stated {
                return Err(format!(
                    "{name} is not the file the recording lists: {found}"
                ));
            }
            let _ = writeln!(lines, "{stated}  {name}");
        }
        if sha256(lines.as_bytes()) != manifest.recording {
            return Err("the digest of the recording is not the one over its files".to_owned());
        }
        Ok(Self {
            root: root.to_owned(),
            manifest,
        })
    }

    /// Every take, as `(data, question)`, in the order of the manifest.
    #[must_use]
    pub fn takes(&self) -> Vec<(String, String)> {
        self.manifest
            .files
            .keys()
            .filter_map(|name| {
                let mut parts = name.strip_suffix("/take.json")?.split('/');
                match (parts.next(), parts.next(), parts.next(), parts.next()) {
                    (Some("takes"), Some(data), Some(question), None) => {
                        Some((data.to_owned(), question.to_owned()))
                    }
                    _ => None,
                }
            })
            .collect()
    }

    /// One take and the trace of its events.
    ///
    /// # Errors
    ///
    /// When its files cannot be read.
    pub fn take(&self, data: &str, question: &str) -> Result<(Take, String), String> {
        let at = self.root.join("takes").join(data).join(question);
        let clip = fs::read_to_string(at.join("clip.txt"))
            .map_err(|error| format!("{data}/{question}/clip.txt: {error}"))?;
        Ok((scenario::read(&at.join("take.json"))?, clip))
    }

    /// A frame by its name, as PNG.
    #[must_use]
    pub fn frame(&self, name: &str) -> Option<Vec<u8>> {
        fs::read(self.root.join("frames").join(format!("{name}.png"))).ok()
    }
}
