//! The kernel as the page of the plugin loads it: the same code as the native build, behind `wasm-bindgen`.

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
