//! The kernel as the page of the plugin loads it: the same code as the native build, behind `wasm-bindgen`.

use std::collections::BTreeMap;

use screen_kernel::{
    dwell::Sample,
    image::Image,
    kernel::{Effect, Event, Kernel, Picture, Watching},
    ladder::Row,
    params::Params,
    pick::Blind,
    selftest,
    units::{Ms, Place, StreamId, WatchId},
};
use wasm_bindgen::prelude::{JsValue, wasm_bindgen};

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

/// Which preset a device runs under: the page says its name, and an unknown name is the lean one.
fn params(preset: &str) -> Params {
    match preset {
        "full" => Params::FULL,
        "prime" => Params::PRIME,
        _ => Params::LEAN,
    }
}

fn why(reason: &str) -> Blind {
    match reason {
        "paused" => Blind::Paused,
        "failed" => Blind::Failed,
        _ => Blind::Ended,
    }
}

/// The kernel of one call, pushed one event at a time: what the page's worker holds.
///
/// Every method answers the effects of that one event, as an array of plain objects. A picture is a
/// `Uint8Array` of the bytes to upload; a screen already sent carries none.
#[wasm_bindgen]
#[derive(Debug)]
pub struct Device {
    kernel: Kernel,
}

#[wasm_bindgen]
impl Device {
    /// A kernel with no stream yet, under the preset of that name: `lean`, `full` or `prime`.
    #[wasm_bindgen(constructor)]
    #[must_use]
    pub fn new(preset: &str) -> Self {
        Self {
            kernel: Kernel::new(params(preset)),
        }
    }

    /// A window started to be watched.
    pub fn opened(&mut self, stream: u32, label: String) -> Vec<JsValue> {
        self.push(Event::StreamOpened {
            stream: StreamId(stream),
            label,
        })
    }

    /// A window is no longer watched.
    pub fn closed(&mut self, stream: u32) -> Vec<JsValue> {
        self.push(Event::StreamClosed {
            stream: StreamId(stream),
        })
    }

    /// One frame of a window, as the PNG the port gave.
    ///
    /// # Errors
    ///
    /// When the bytes are no PNG this frame is dropped and the answer is empty; the stream goes on.
    pub fn frame(&mut self, stream: u32, at: f64, png: &[u8]) -> Vec<JsValue> {
        match Image::from_png(png) {
            Ok(image) => self.push(Event::Frame {
                stream: StreamId(stream),
                at: ms(at),
                image,
            }),
            Err(_) => Vec::new(),
        }
    }

    /// A frame could not be taken, and why: one of `paused`, `ended` or `failed`.
    pub fn blind(&mut self, stream: u32, at: f64, reason: &str) -> Vec<JsValue> {
        self.push(Event::Blind {
            stream: StreamId(stream),
            at: ms(at),
            why: why(reason),
        })
    }

    /// Where the pointer was over a window, in ten-thousandths of it; outside it when either is negative.
    pub fn pointer(&mut self, stream: u32, at: f64, x: i32, y: i32) -> Vec<JsValue> {
        let place = (x >= 0 && y >= 0).then(|| {
            Place::new(
                u16::try_from(x).unwrap_or(u16::MAX),
                u16::try_from(y).unwrap_or(u16::MAX),
            )
        });
        self.push(Event::Pointer {
            stream: StreamId(stream),
            sample: Sample { at: ms(at), place },
        })
    }

    /// The person started to speak.
    #[wasm_bindgen(js_name = speechStart)]
    pub fn speech_start(&mut self, at: f64) -> Vec<JsValue> {
        self.push(Event::SpeechStart { at: ms(at) })
    }

    /// The person stopped speaking: a sentence ended.
    #[wasm_bindgen(js_name = speechEnd)]
    pub fn speech_end(&mut self, at: f64) -> Vec<JsValue> {
        self.push(Event::SpeechEnd { at: ms(at) })
    }

    /// Tell me when this window stops changing for this long. A number already watching is replaced.
    pub fn watch(&mut self, id: u32, stream: u32, still_ms: f64) -> Vec<JsValue> {
        self.push(Event::Watch {
            id: WatchId(id),
            stream: StreamId(stream),
            what: Watching::Still { ms: ms(still_ms) },
        })
    }

    /// Stop waiting for that.
    pub fn unwatch(&mut self, id: u32) -> Vec<JsValue> {
        self.push(Event::Unwatch { id: WatchId(id) })
    }

    fn push(&mut self, event: Event) -> Vec<JsValue> {
        self.kernel.push(event).iter().map(told).collect()
    }
}

#[expect(
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    clippy::as_conversions,
    reason = "a time of a call in milliseconds is far below 2^53"
)]
fn ms(at: f64) -> Ms {
    Ms(at.max(0.0) as u64)
}

fn set(on: &js_sys::Object, name: &str, value: &JsValue) {
    let _ = js_sys::Reflect::set(on, &JsValue::from_str(name), value);
}

fn pictures_js(items: &[Picture]) -> js_sys::Array {
    let list = js_sys::Array::new();
    for picture in items {
        let one = js_sys::Object::new();
        set(
            &one,
            "stream",
            &JsValue::from_f64(f64::from(picture.stream.0)),
        );
        set(
            &one,
            "screen",
            &JsValue::from_f64(f64::from(picture.shot.0)),
        );
        set(&one, "shows", &JsValue::from_str(shows(picture.kind)));
        match &picture.bytes {
            Some(bytes) => set(
                &one,
                "picture",
                &js_sys::Uint8Array::from(&bytes[..]).into(),
            ),
            None => set(&one, "picture", &JsValue::NULL),
        }
        list.push(&one);
    }
    list
}

/// One effect as a plain object the page can read without knowing this crate.
fn told(effect: &Effect) -> JsValue {
    let out = js_sys::Object::new();
    match effect {
        Effect::Keep(kept) => {
            set(&out, "kind", &JsValue::from_str("keep"));
            set(&out, "stream", &JsValue::from_f64(f64::from(kept.stream.0)));
            set(
                &out,
                "screen",
                &JsValue::from_f64(f64::from(kept.shot.id.0)),
            );
            set(&out, "since", &JsValue::from_f64(number(kept.shot.since.0)));
            set(
                &out,
                "keptAt",
                &JsValue::from_f64(number(kept.shot.kept_at.0)),
            );
            set(&out, "line", &JsValue::from_str(&kept.line));
            set(&out, "mediaType", &JsValue::from_str(kept.media_type));
            set(
                &out,
                "picture",
                &js_sys::Uint8Array::from(&kept.picture[..]).into(),
            );
        }
        Effect::Entry(entry) => {
            set(&out, "kind", &JsValue::from_str("entry"));
            set(
                &out,
                "from",
                &JsValue::from_f64(number(entry.sentence.from.0)),
            );
            set(&out, "to", &JsValue::from_f64(number(entry.sentence.to.0)));
            set(&out, "level", &JsValue::from_str(level(entry.level)));
            set(
                &out,
                "blind",
                &JsValue::from_bool(entry.row == Row::AllBlind),
            );
            set(&out, "text", &JsValue::from_str(&entry.text));
            set(&out, "pictures", &pictures_js(&entry.pictures));
            set(&out, "views", &pictures_js(&entry.views));
        }
        Effect::WatchHit {
            id,
            stream,
            shot,
            at,
        } => {
            set(&out, "kind", &JsValue::from_str("watch-hit"));
            set(&out, "watch", &JsValue::from_f64(f64::from(id.0)));
            set(&out, "stream", &JsValue::from_f64(f64::from(stream.0)));
            match shot {
                Some(shot) => set(&out, "screen", &JsValue::from_f64(f64::from(shot.0))),
                None => set(&out, "screen", &JsValue::NULL),
            }
            set(&out, "at", &JsValue::from_f64(number(at.0)));
        }
        Effect::WatchGone { id, why } => {
            set(&out, "kind", &JsValue::from_str("watch-gone"));
            set(&out, "watch", &JsValue::from_f64(f64::from(id.0)));
            set(&out, "why", &JsValue::from_str(why_gone(*why)));
        }
        _ => set(&out, "kind", &JsValue::from_str("unknown")),
    }
    out.into()
}

#[expect(
    clippy::cast_precision_loss,
    clippy::as_conversions,
    reason = "a time of a call is far below 2^53"
)]
fn number(at: u64) -> f64 {
    at as f64
}

fn why_gone(why: screen_kernel::kernel::Gone) -> &'static str {
    match why {
        screen_kernel::kernel::Gone::Ended => "ended",
        screen_kernel::kernel::Gone::Replaced => "replaced",
        screen_kernel::kernel::Gone::Taken => "taken",
        _ => "unknown",
    }
}

fn level(level: screen_kernel::ladder::Level) -> &'static str {
    match level {
        screen_kernel::ladder::Level::Nothing => "nothing",
        screen_kernel::ladder::Level::Words => "words",
        screen_kernel::ladder::Level::Pictures => "pictures",
        _ => "unknown",
    }
}

fn shows(kind: screen_kernel::kernel::PictureKind) -> &'static str {
    match kind {
        screen_kernel::kernel::PictureKind::Whole => "whole",
        screen_kernel::kernel::PictureKind::Marked => "marked",
        screen_kernel::kernel::PictureKind::CloseUp => "close-up",
        _ => "unknown",
    }
}
