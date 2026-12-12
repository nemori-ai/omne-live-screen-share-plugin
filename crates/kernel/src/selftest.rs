//! What the picture work answers for one frame, written so two builds of the kernel can be compared.

use std::fmt::Write as _;

use crate::{
    digest::fnv1a64,
    draw::{self, Pixel},
    encode::{self, Encoding},
    image::Image,
    params::Params,
    replay::{self, Written},
    scale,
};

/// The longer sides a kept picture is scaled to in this check.
const LONG_EDGES: [u32; 2] = [1280, 640];

fn line(out: &mut String, name: &str, bytes: &[u8]) {
    writeln!(out, "{name} {} {:016x}", bytes.len(), fnv1a64(bytes))
        .expect("writing to a string cannot fail");
}

fn encoded(out: &mut String, name: &str, image: &Image, encoding: Encoding) {
    match encode::encode(image, encoding) {
        Ok(bytes) => line(out, name, &bytes),
        Err(error) => {
            writeln!(out, "{name} failed: {error}").expect("writing to a string cannot fail");
        }
    }
}

/// Runs every picture operation on one PNG frame and answers a line for each: its name, the byte count and a digest.
///
/// The lines are the same for the same frame on every target: that is what the check of the two builds compares.
/// A frame that cannot be decoded answers one line saying why.
pub fn picture_digests(png: &[u8]) -> String {
    let mut out = String::new();
    let frame = match Image::from_png(png) {
        Ok(frame) => frame,
        Err(error) => return format!("frame failed: {error}\n"),
    };
    line(
        &mut out,
        &format!("frame {}x{}", frame.width(), frame.height()),
        frame.rgba(),
    );
    for long in LONG_EDGES {
        let scaled = scale::fit_long_edge(&frame, long);
        line(
            &mut out,
            &format!("scaled-{long} {}x{}", scaled.width(), scaled.height()),
            scaled.rgba(),
        );
        encoded(
            &mut out,
            &format!("jpeg-82-{long}"),
            &scaled,
            Encoding::Jpeg { quality: 82 },
        );
        encoded(
            &mut out,
            &format!("webp-lossless-{long}"),
            &scaled,
            Encoding::WebpLossless,
        );
        let mut marked = scaled;
        let centre = Pixel {
            x: marked.width() / 3,
            y: marked.height() / 2,
        };
        draw::ring(&mut marked, centre, 28);
        draw::badge(
            &mut marked,
            Pixel {
                x: centre.x + 30,
                y: centre.y.saturating_sub(30),
            },
            12,
            3,
        );
        line(&mut out, &format!("marked-{long}"), marked.rgba());
        encoded(
            &mut out,
            &format!("marked-jpeg-82-{long}"),
            &marked,
            Encoding::Jpeg { quality: 82 },
        );
    }
    out
}

/// Runs a trace through a kernel with each of the three presets and answers what each wrote down.
///
/// A trace that cannot be run answers one line saying why.
pub fn replay_digests(trace: &str, frame: &dyn Fn(&str) -> Option<Vec<u8>>) -> String {
    let mut out = String::new();
    for (name, params) in [
        ("lean", Params::LEAN),
        ("full", Params::FULL),
        ("prime", Params::PRIME),
    ] {
        match replay::run(trace, params, frame) {
            Ok(effects) => {
                let _ = writeln!(
                    out,
                    "# {name}: {} effects\n{}",
                    effects.len(),
                    Written(&effects)
                );
            }
            Err(error) => {
                let _ = writeln!(out, "# {name}: {error}");
            }
        }
    }
    out
}
