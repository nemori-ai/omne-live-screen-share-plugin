//! Replaying a recorded trace of events through a kernel, and writing down what it answered.
//!
//! A trace is text, one event a line:
//!
//! ```text
//! open 1 Shop · Headphones
//! frame 1 0 shop-a
//! pointer 1 5200 2500 7500
//! pointer 1 5900 -
//! blind 1 9000 paused
//! speech-start 5200
//! speech-end 7000
//! close 1
//! ```
//!
//! Times are milliseconds; a frame names a PNG the caller holds; a pointer is in ten-thousandths of the window,
//! or `-` when it is outside. Empty lines and lines that start with `#` are skipped.

use std::{error::Error, fmt};

use crate::{
    digest::fnv1a64,
    dwell::Sample,
    image::Image,
    kernel::{Effect, Event, Kernel, PictureKind, Watching},
    params::Params,
    pick::Blind,
    units::{Ms, Place, StreamId, WatchId},
};

/// A line of a trace that is no event.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReplayError {
    /// The number of the line, from 1.
    pub line: usize,
    /// What is wrong with it.
    pub reason: String,
}

impl fmt::Display for ReplayError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "line {} of the trace is no event: {}",
            self.line, self.reason
        )
    }
}

impl Error for ReplayError {}

fn number<T: std::str::FromStr>(word: Option<&str>, what: &str) -> Result<T, String> {
    let word = word.ok_or_else(|| format!("{what} is missing"))?;
    word.parse()
        .map_err(|_| format!("{what} is no number: {word}"))
}

fn event(line: &str, frame: &dyn Fn(&str) -> Option<Vec<u8>>) -> Result<Event, String> {
    let (kind, rest) = line.split_once(' ').unwrap_or((line, ""));
    let mut words = rest.split(' ');
    let stream =
        |words: &mut std::str::Split<'_, char>| number(words.next(), "the stream").map(StreamId);
    let at = |words: &mut std::str::Split<'_, char>| number(words.next(), "the time").map(Ms);
    match kind {
        "open" => {
            let (id, label) = rest.split_once(' ').unwrap_or((rest, ""));
            Ok(Event::StreamOpened {
                stream: StreamId(number(Some(id), "the stream")?),
                label: label.to_owned(),
            })
        }
        "close" => Ok(Event::StreamClosed {
            stream: stream(&mut words)?,
        }),
        "frame" => {
            let (stream, at) = (stream(&mut words)?, at(&mut words)?);
            let name = words.next().ok_or("the frame has no name")?;
            let png = frame(name).ok_or_else(|| format!("no frame is named {name}"))?;
            let image = Image::from_png(&png).map_err(|error| format!("frame {name}: {error}"))?;
            Ok(Event::Frame { stream, at, image })
        }
        "blind" => {
            let (stream, at) = (stream(&mut words)?, at(&mut words)?);
            let why = match words.next() {
                Some("paused") => Blind::Paused,
                Some("ended") => Blind::Ended,
                Some("failed") => Blind::Failed,
                other => {
                    return Err(format!(
                        "the reason is none of paused, ended, failed: {other:?}"
                    ));
                }
            };
            Ok(Event::Blind { stream, at, why })
        }
        "pointer" => {
            let (stream, at) = (stream(&mut words)?, at(&mut words)?);
            let place = match words.next() {
                Some("-") => None,
                x => Some(Place::new(number(x, "x")?, number(words.next(), "y")?)),
            };
            Ok(Event::Pointer {
                stream,
                sample: Sample { at, place },
            })
        }
        "watch" => {
            let id = WatchId(number(words.next(), "the watch")?);
            let stream = stream(&mut words)?;
            let what = match words.next() {
                Some("still") => Watching::Still {
                    ms: Ms(number(words.next(), "how long")?),
                },
                other => return Err(format!("the kernel watches for none of still: {other:?}")),
            };
            Ok(Event::Watch { id, stream, what })
        }
        "unwatch" => Ok(Event::Unwatch {
            id: WatchId(number(words.next(), "the watch")?),
        }),
        "speech-start" => Ok(Event::SpeechStart {
            at: at(&mut words)?,
        }),
        "speech-end" => Ok(Event::SpeechEnd {
            at: at(&mut words)?,
        }),
        other => Err(format!("no event is called {other}")),
    }
}

/// Runs a trace through a new kernel and answers every effect, in order.
///
/// `frame` answers the PNG bytes of a frame by its name.
///
/// # Errors
///
/// When a line is no event: an unknown kind, a missing or malformed number, or a frame the caller does not hold
/// or that is no PNG.
pub fn run(
    trace: &str,
    params: Params,
    frame: &dyn Fn(&str) -> Option<Vec<u8>>,
) -> Result<Vec<Effect>, ReplayError> {
    let mut kernel = Kernel::new(params);
    let mut effects = Vec::new();
    for (index, line) in trace.lines().enumerate() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let event = event(line, frame).map_err(|reason| ReplayError {
            line: index + 1,
            reason,
        })?;
        effects.extend(kernel.push(event));
    }
    Ok(effects)
}

fn kind(kind: PictureKind) -> &'static str {
    match kind {
        PictureKind::Whole => "whole",
        PictureKind::Marked => "marked",
        PictureKind::CloseUp => "close-up",
    }
}

/// Effects as text: every number, every word and a digest of every picture.
///
/// Two builds of the kernel that answer the same effects write the same text, byte for byte.
#[derive(Debug, Clone, Copy)]
pub struct Written<'a>(pub &'a [Effect]);

impl fmt::Display for Written<'_> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        for effect in self.0 {
            match effect {
                Effect::Keep(kept) => writeln!(
                    f,
                    "keep stream={} shot={} since={} at={} why={:?} {} bytes={} fnv={:016x} | {}",
                    kept.stream.0,
                    kept.shot.id.0,
                    kept.shot.since.0,
                    kept.shot.kept_at.0,
                    kept.shot.why,
                    kept.media_type,
                    kept.picture.len(),
                    fnv1a64(&kept.picture),
                    kept.line
                )?,
                Effect::Entry(entry) => {
                    writeln!(
                        f,
                        "entry from={} to={} row={:?} level={:?} pictures={} views={}",
                        entry.sentence.from.0,
                        entry.sentence.to.0,
                        entry.row,
                        entry.level,
                        entry.pictures.len(),
                        entry.views.len()
                    )?;
                    for picture in &entry.pictures {
                        let bytes = picture.bytes.as_deref();
                        writeln!(
                            f,
                            "  picture stream={} shot={} {} bytes={} fnv={:016x}",
                            picture.stream.0,
                            picture.shot.0,
                            kind(picture.kind),
                            bytes.map_or(0, <[u8]>::len),
                            bytes.map_or(0, fnv1a64)
                        )?;
                    }
                    for view in &entry.views {
                        let bytes = view.bytes.as_deref();
                        writeln!(
                            f,
                            "  view stream={} shot={} {} bytes={} fnv={:016x}",
                            view.stream.0,
                            view.shot.0,
                            kind(view.kind),
                            bytes.map_or(0, <[u8]>::len),
                            bytes.map_or(0, fnv1a64)
                        )?;
                    }
                    for line in entry.text.lines() {
                        writeln!(f, "  | {line}")?;
                    }
                }
                Effect::WatchHit {
                    id,
                    stream,
                    shot,
                    at,
                } => writeln!(
                    f,
                    "watch-hit id={} stream={} shot={} at={}",
                    id.0,
                    stream.0,
                    shot.map_or_else(|| "-".to_owned(), |shot| shot.0.to_string()),
                    at.0
                )?,
                Effect::WatchGone { id, why } => {
                    writeln!(f, "watch-gone id={} why={why:?}", id.0)?;
                }
            }
        }
        Ok(())
    }
}
