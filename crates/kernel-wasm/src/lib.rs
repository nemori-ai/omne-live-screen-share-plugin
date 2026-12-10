//! The kernel as the page of the plugin loads it: the same code as the native build, behind `wasm-bindgen`.

use std::collections::BTreeMap;

use screen_kernel::selftest;
use wasm_bindgen::prelude::wasm_bindgen;

/// What the picture work answers for one frame given as PNG bytes, one line an operation.
///
/// Both builds print the same lines for the same frame; the check that compares them calls this.
#[wasm_bindgen(js_name = pictureDigests)]
#[must_use]
pub fn picture_digests(png: &[u8]) -> String {
    selftest::picture_digests(png)
}

/// A recorded clip to run through the kernel: its trace, and the frames the trace names.
#[wasm_bindgen]
#[derive(Debug)]
pub struct Replay {
    trace: String,
    frames: BTreeMap<String, Vec<u8>>,
}

#[wasm_bindgen]
impl Replay {
    /// A clip with its trace and no frame yet.
    #[wasm_bindgen(constructor)]
    #[must_use]
    pub fn new(trace: String) -> Self {
        Self {
            trace,
            frames: BTreeMap::new(),
        }
    }

    /// Gives the PNG bytes of the frame the trace calls `name`.
    pub fn frame(&mut self, name: String, png: Vec<u8>) {
        self.frames.insert(name, png);
    }

    /// What the kernel answers for the clip, written down: the same text as the native build writes.
    #[must_use]
    pub fn digests(&self) -> String {
        selftest::replay_digests(&self.trace, &|name| self.frames.get(name).cloned())
    }
}
