//! The kernel: events of the device in, what to keep and what to show for each sentence out.

use std::{
    collections::{BTreeMap, BTreeSet},
    fmt,
};

use crate::{
    align::{self, Shot},
    change,
    compose::{self, MAX_RINGS},
    dwell::{Dwell, Dwells, Sample},
    image::Image,
    ladder::{Facts, Level, Row},
    merge::{self, Merged},
    params::Params,
    pick::{self, Blind, Class, Drift, Keep, Moved, PickEvent, PickState},
    scale,
    units::{Ms, ShotId, Span, StreamId, WatchId},
    words::{self, Part, TimelineHint, UnpicturedPointer},
};

/// Something the device saw or heard.
#[derive(Debug, Clone, PartialEq, Eq)]
#[non_exhaustive]
pub enum Event {
    /// A window started to be watched.
    StreamOpened {
        /// Which stream it is.
        stream: StreamId,
        /// How the person reads the window: its application and title.
        label: String,
    },
    /// A window is no longer watched.
    StreamClosed {
        /// Which stream.
        stream: StreamId,
    },
    /// A frame of a window.
    Frame {
        /// Which stream.
        stream: StreamId,
        /// When it was taken.
        at: Ms,
        /// Its pixels.
        image: Image,
    },
    /// A frame of a window could not be taken.
    Blind {
        /// Which stream.
        stream: StreamId,
        /// When.
        at: Ms,
        /// Why.
        why: Blind,
    },
    /// A reading of the pointer over a window.
    Pointer {
        /// Which stream.
        stream: StreamId,
        /// The reading.
        sample: Sample,
    },
    /// The person started to speak.
    SpeechStart {
        /// When.
        at: Ms,
    },
    /// The person stopped speaking: a sentence ended.
    SpeechEnd {
        /// When.
        at: Ms,
    },
    /// Tell me when this window does this. A number already watching is replaced.
    Watch {
        /// What to call it when it happens.
        id: WatchId,
        /// Which window to watch.
        stream: StreamId,
        /// What to wait for.
        what: Watching,
    },
    /// Stop waiting for that; nothing happens when nothing was waiting.
    Unwatch {
        /// Which one.
        id: WatchId,
    },
}

/// What the device can judge of a window on its own, without asking anyone.
///
/// It can see that a window stopped changing. It cannot see that a thing is *finished*: whether the stillness
/// means what the person asked about is for whoever reads the entry to say.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[non_exhaustive]
pub enum Watching {
    /// The window has shown the same screen for this long.
    Still {
        /// How long.
        ms: Ms,
    },
}

/// Why something watched is no longer watched.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[non_exhaustive]
pub enum Gone {
    /// The window it watched is no longer watched, so it can never happen.
    Ended,
    /// Another watch was set under the same number.
    Replaced,
    /// Whoever set it took it back.
    Taken,
}

/// A screen to keep on the timeline.
#[derive(Clone, PartialEq, Eq)]
pub struct Kept {
    /// Which stream showed it.
    pub stream: StreamId,
    /// What the alignment knows of it: its number, since when it was shown, when and why it was kept.
    pub shot: Shot,
    /// The whole window, scaled and encoded.
    pub picture: Vec<u8>,
    /// The media type of the picture.
    pub media_type: &'static str,
    /// The line the timeline holds for it.
    pub line: String,
}

/// What a picture of an entry shows.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[non_exhaustive]
pub enum PictureKind {
    /// A kept screen as it was kept: its bytes went with [`Effect::Keep`] and are not sent again.
    Whole,
    /// The newest screen with a ring at each place the pointer rested.
    Marked,
    /// A square of the newest screen around the last place the pointer rested, at full size.
    CloseUp,
}

impl fmt::Debug for Kept {
    /// Without the bytes of the picture: only how many there are.
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Kept")
            .field("stream", &self.stream)
            .field("shot", &self.shot)
            .field("picture", &self.picture.len())
            .field("media_type", &self.media_type)
            .field("line", &self.line)
            .finish()
    }
}

/// One picture of an entry.
#[derive(Clone, PartialEq, Eq)]
pub struct Picture {
    /// Which stream it is of.
    pub stream: StreamId,
    /// Which kept screen it is of.
    pub shot: ShotId,
    /// What it shows.
    pub kind: PictureKind,
    /// Its bytes; none for [`PictureKind::Whole`], whose bytes the kept screen already carried.
    pub bytes: Option<Vec<u8>>,
}

impl fmt::Debug for Picture {
    /// Without the bytes: only how many there are.
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Picture")
            .field("stream", &self.stream)
            .field("shot", &self.shot)
            .field("kind", &self.kind)
            .field("bytes", &self.bytes.as_ref().map(Vec::len))
            .finish()
    }
}

/// What is made ready for one sentence.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Entry {
    /// When the sentence was said.
    pub sentence: Span,
    /// The row of the table it fell on.
    pub row: Row,
    /// What it carries: words, or words and pictures.
    pub level: Level,
    /// The words.
    pub text: String,
    /// The pictures attached directly to this entry, in the order the words number them.
    pub pictures: Vec<Picture>,
    /// Newly archived marked views of superseded screens not attached in [`Self::pictures`], to store on the
    /// timeline once so `sharedwindow__picture(..., pointer: true)` can serve them without upfront prompt tokens.
    pub views: Vec<Picture>,
}

/// What the kernel answers.
#[derive(Debug, Clone, PartialEq, Eq)]
#[non_exhaustive]
pub enum Effect {
    /// Keep this screen on the timeline.
    Keep(Kept),
    /// This is the entry of the sentence that just ended.
    Entry(Entry),
    /// Something watched happened.
    WatchHit {
        /// Which watch.
        id: WatchId,
        /// Of which window.
        stream: StreamId,
        /// The newest screen of that window, where there is one.
        shot: Option<ShotId>,
        /// When it was seen.
        at: Ms,
    },
    /// Something watched will not happen, and nobody else would know.
    WatchGone {
        /// Which watch.
        id: WatchId,
        /// Why.
        why: Gone,
    },
}

const MAX_ARCHIVED_SHOTS: usize = 24;
const MAX_UNPICTURED_POINTER_SHOTS: usize = 8;
const MAX_TIMELINE_HINTS: usize = 12;

fn scaled_size(width: u32, height: u32, long_edge: u32) -> (u32, u32) {
    let long = long_edge.max(1);
    if width.max(height) <= long {
        (width, height)
    } else {
        scale::fitted(width, height, long)
    }
}

#[derive(Debug, Clone)]
struct ArchivedRings {
    rings: Vec<Dwell>,
    marked: Vec<u8>,
    size: (u32, u32),
    pixels: Vec<(u32, u32)>,
}

#[derive(Debug)]
struct Stream {
    label: String,
    state: PickState,
    /// The frame in hand, and since when the window shows it.
    frame: Option<Image>,
    since: Ms,
    /// Since when this window has been *seen* to show it: a stretch nobody could see does not count as still.
    seen_since: Ms,
    /// The screens kept, oldest first, and the pixels of the newest.
    kept: Vec<Shot>,
    kept_frame: Option<Image>,
    /// Scaled picture dimensions `(width, height)` of each kept screen.
    shot_sizes: BTreeMap<ShotId, (u32, u32)>,
    /// Pointer rests and pre-rendered marked pictures of superseded kept screens, bounded in count.
    archived: BTreeMap<ShotId, ArchivedRings>,
    /// Superseded screens whose archived marked view has already been emitted to the timeline.
    sent_views: BTreeSet<ShotId>,
    /// The frame in hand differs from the newest kept screen.
    newer: bool,
    dwells: Dwells,
    /// The newest kept screen a picture of which went with an entry.
    shown: Option<ShotId>,
    /// Screens attached as pictures in the immediately preceding entry (already in `carry: 2` hand-over).
    prev_entry_shots: Vec<ShotId>,
    blind: Option<Blind>,
}

impl Stream {
    fn new(label: String, params: &Params) -> Self {
        Self {
            label,
            state: PickState::Empty,
            frame: None,
            since: Ms(0),
            seen_since: Ms(0),
            kept: Vec::new(),
            kept_frame: None,
            shot_sizes: BTreeMap::new(),
            archived: BTreeMap::new(),
            sent_views: BTreeSet::new(),
            newer: false,
            dwells: Dwells::new(params.resting),
            shown: None,
            prev_entry_shots: Vec::new(),
            blind: None,
        }
    }

    fn open(&self) -> bool {
        self.state != PickState::Closed
    }

    fn unseen(&self) -> Option<&'static str> {
        match self.state {
            PickState::Blind { why } => Some(words::blind_as(Some(why))),
            PickState::Empty => Some(words::blind_as(None)),
            _ => None,
        }
    }

    /// Archives any completed pointer rests on the screen being superseded at `since`, bounded in count.
    fn archive_superseded(&mut self, since: Ms, params: &Params) {
        let (Some(&prev_shot), Some(prev_frame)) = (self.kept.last(), self.kept_frame.as_ref())
        else {
            return;
        };
        let end = since.minus(1).max(prev_shot.since);
        let prev_all: Vec<Dwell> = self
            .dwells
            .within(Span::new(prev_shot.since, end))
            .into_iter()
            .filter(|dwell| dwell.span.from < since)
            .map(|mut dwell| {
                dwell.span.from = dwell.span.from.max(prev_shot.since);
                dwell.span.to = dwell.span.to.min(since);
                dwell
            })
            .filter(|dwell| dwell.span.to.since(dwell.span.from) >= params.resting.min_ms)
            .collect();
        let prev_rings = prev_all[prev_all.len().saturating_sub(MAX_RINGS)..].to_vec();
        if prev_rings.is_empty() {
            return;
        }
        let places: Vec<_> = prev_rings.iter().map(|ring| ring.place).collect();
        if let Ok(made) =
            compose::marked_with_pixels(prev_frame, &places, params.long_edge, params.encoding)
        {
            self.archived.insert(
                prev_shot.id,
                ArchivedRings {
                    rings: prev_rings,
                    marked: made.bytes,
                    size: made.size,
                    pixels: made.pixels,
                },
            );
            if self.archived.len() > MAX_ARCHIVED_SHOTS
                && let Some(&oldest) = self.archived.keys().next()
            {
                self.archived.remove(&oldest);
                self.sent_views.remove(&oldest);
            }
        }
    }
}

fn class_of(per_mille: u32, params: &Params) -> Class {
    if per_mille >= params.big_per_mille {
        Class::Big
    } else if per_mille >= params.small_per_mille {
        Class::Small
    } else {
        Class::Same
    }
}

/// Whether a kept screen is another screen than the one before it, not a change within it.
fn another_screen(why: Keep) -> bool {
    matches!(
        why,
        Keep::First | Keep::SeenAgain | Keep::Settled(Moved::NewScreen)
    )
}

/// The kernel of one call: the streams watched and the sentence being said.
#[derive(Debug)]
pub struct Kernel {
    params: Params,
    streams: BTreeMap<StreamId, Stream>,
    next_shot: u32,
    speaking_since: Option<Ms>,
    /// What the agent asked to be told about, by the number it gave.
    watches: BTreeMap<WatchId, Watch>,
}

/// One thing the agent is waiting for.
#[derive(Debug, Clone, Copy)]
struct Watch {
    /// Which window it watches.
    stream: StreamId,
    /// What it waits for.
    what: Watching,
}

impl Kernel {
    /// A kernel with no stream yet.
    #[must_use]
    pub fn new(params: Params) -> Self {
        Self {
            params,
            streams: BTreeMap::new(),
            next_shot: 1,
            speaking_since: None,
            watches: BTreeMap::new(),
        }
    }

    /// Takes one event and answers its effects, in the order they are to be carried out.
    ///
    /// The same events in the same order give the same effects, byte for byte. An event of a stream that was
    /// never opened, or is closed, has no effect.
    pub fn push(&mut self, event: Event) -> Vec<Effect> {
        match event {
            Event::StreamOpened { stream, label } => {
                self.streams
                    .entry(stream)
                    .or_insert_with(|| Stream::new(label, &self.params));
                Vec::new()
            }
            Event::StreamClosed { stream } => {
                self.step(stream, Ms(0), PickEvent::Closed);
                // Nothing watching that window can ever happen now, and nobody else is in a place to say so.
                let ended: Vec<WatchId> = self
                    .watches
                    .iter()
                    .filter(|(_, watch)| watch.stream == stream)
                    .map(|(id, _)| *id)
                    .collect();
                ended
                    .into_iter()
                    .map(|id| {
                        self.watches.remove(&id);
                        Effect::WatchGone {
                            id,
                            why: Gone::Ended,
                        }
                    })
                    .collect()
            }
            Event::Frame { stream, at, image } => {
                let mut effects: Vec<Effect> = self.frame(stream, at, image).into_iter().collect();
                effects.extend(self.hits(stream, at));
                effects
            }
            Event::Watch { id, stream, what } => {
                let replaced =
                    self.watches
                        .insert(id, Watch { stream, what })
                        .map(|_| Effect::WatchGone {
                            id,
                            why: Gone::Replaced,
                        });
                replaced.into_iter().collect()
            }
            Event::Unwatch { id } => self
                .watches
                .remove(&id)
                .map(|_| Effect::WatchGone {
                    id,
                    why: Gone::Taken,
                })
                .into_iter()
                .collect(),
            Event::Blind { stream, at, why } => {
                if let Some(held) = self.streams.get_mut(&stream).filter(|held| held.open()) {
                    held.blind = Some(why);
                    held.dwells.push(Sample { at, place: None });
                }
                self.step(stream, at, PickEvent::Blind { why });
                Vec::new()
            }
            Event::Pointer { stream, sample } => {
                if let Some(held) = self.streams.get_mut(&stream).filter(|held| held.open()) {
                    held.dwells.push(sample);
                }
                Vec::new()
            }
            Event::SpeechStart { at } => {
                self.speaking_since.get_or_insert(at);
                Vec::new()
            }
            Event::SpeechEnd { at } => self.sentence(at),
        }
    }

    /// What of this window the agent is waiting for has now happened, judged on the frame just taken.
    ///
    /// Stillness is judged only when a frame arrives: a window nobody can see is not still, it is unseen.
    fn hits(&mut self, stream: StreamId, at: Ms) -> Vec<Effect> {
        let Some(held) = self.streams.get(&stream) else {
            return Vec::new();
        };
        let still = at.0.saturating_sub(held.seen_since.0);
        let shot = held.kept.last().map(|shot| shot.id);
        let hit: Vec<WatchId> = self
            .watches
            .iter()
            .filter(|(_, watch)| watch.stream == stream)
            .filter(|(_, watch)| match watch.what {
                Watching::Still { ms } => still >= ms.0,
            })
            .map(|(id, _)| *id)
            .collect();
        hit.into_iter()
            .map(|id| {
                self.watches.remove(&id);
                Effect::WatchHit {
                    id,
                    stream,
                    shot,
                    at,
                }
            })
            .collect()
    }

    fn step(&mut self, stream: StreamId, at: Ms, event: PickEvent) -> Option<Keep> {
        let held = self.streams.get_mut(&stream)?;
        let (state, keep) = pick::stepped(held.state, event, self.params.settle_ms);
        held.state = state;
        if matches!(event, PickEvent::Frame { .. }) {
            held.blind = None;
        }
        let _ = at;
        keep
    }

    fn frame(&mut self, stream: StreamId, at: Ms, image: Image) -> Option<Effect> {
        let params = self.params;
        let held = self.streams.get_mut(&stream).filter(|held| held.open())?;
        let change = held
            .frame
            .as_ref()
            .map(|before| change::diff(before, &image, params.grid));
        let class = change
            .as_ref()
            .map_or(Class::Big, |change| class_of(change.per_mille(), &params));
        if change.is_some() && matches!(class, Class::Small | Class::Big) {
            held.dwells.cut_at(at);
        }
        if change.as_ref().is_none_or(|change| !change.is_none()) {
            held.since = at;
            held.seen_since = at;
            held.newer = true;
        } else if held.blind.is_some() {
            // The window shows what it showed before the pause, but whatever it did meanwhile was not seen.
            // Being still is counted from here, not from before a stretch nobody could watch.
            held.seen_since = at;
        }
        held.dwells.shaped(image.width(), image.height());
        held.frame = Some(image);
        let keep = self.step(stream, at, PickEvent::Frame { at, class })?;
        self.keep(stream, at, keep)
    }

    /// How far the frame in hand of a stream is from its newest kept screen.
    fn drift(&self, stream: StreamId) -> Drift {
        let held = &self.streams[&stream];
        let (Some(frame), Some(kept), true) = (&held.frame, &held.kept_frame, held.newer) else {
            return Drift::None;
        };
        let change = change::diff(kept, frame, self.params.grid);
        match class_of(change.per_mille(), &self.params) {
            Class::Same if change.is_none() => Drift::None,
            Class::Same => Drift::Slight,
            Class::Small | Class::Big => Drift::Clear,
        }
    }

    /// Keeps the frame in hand of a stream, unless it is, pixel for pixel, the screen kept last.
    fn keep(&mut self, stream: StreamId, at: Ms, why: Keep) -> Option<Effect> {
        let params = self.params;
        let held = self.streams.get_mut(&stream)?;
        let frame = held.frame.as_ref()?;
        held.newer = false;
        if held.kept_frame.as_ref() == Some(frame) {
            return None;
        }
        let picture = compose::whole(frame, params.long_edge, params.encoding).ok()?;
        let since = if matches!(why, Keep::First | Keep::SeenAgain) {
            at
        } else {
            held.since
        };
        if why != Keep::Refreshed {
            held.archive_superseded(since, &params);
        }
        let frame = held.frame.as_ref()?;
        let shot = Shot {
            id: ShotId(self.next_shot),
            since,
            kept_at: at,
            why,
        };
        self.next_shot += 1;
        held.shot_sizes.insert(
            shot.id,
            scaled_size(frame.width(), frame.height(), params.long_edge),
        );
        held.kept.push(shot);
        held.kept_frame = Some(frame.clone());
        Some(Effect::Keep(Kept {
            stream,
            shot,
            picture,
            media_type: params.encoding.media_type(),
            line: words::kept_line(&held.label, shot),
        }))
    }

    fn sentence(&mut self, at: Ms) -> Vec<Effect> {
        let sentence = Span::new(self.speaking_since.take().unwrap_or(at), at);
        let window = align::window(sentence, self.params.lead_ms);
        let open: Vec<StreamId> = self
            .streams
            .iter()
            .filter(|(_, held)| held.open())
            .map(|(id, _)| *id)
            .collect();
        let mut effects: Vec<Effect> = open
            .iter()
            .filter_map(|id| {
                let why = pick::at_speech_end(self.streams[id].state, self.drift(*id))?;
                self.keep(*id, at, why)
            })
            .collect();
        let found: Vec<(StreamId, Found)> = open
            .iter()
            .map(|id| {
                (
                    *id,
                    Found::of(&self.streams[id], window, self.params.earlier),
                )
            })
            .collect();
        let alone: Vec<Facts> = found.iter().map(|(_, each)| each.facts()).collect();
        let Merged {
            row,
            level,
            each: levels,
            budget,
        } = merge::merged(&alone, self.params.ladder, self.params.max_pictures);
        if level == Level::Nothing {
            return effects;
        }
        let mut parts = Vec::new();
        let mut pictures = Vec::new();
        let mut views = Vec::new();
        for ((id, each), own) in found.into_iter().zip(levels) {
            let part = each.into_part(&self.streams[&id], own, budget, self.params.long_edge);
            if part.pictured > 0 {
                self.pictures(id, &part, &mut pictures);
            } else {
                self.streams
                    .get_mut(&id)
                    .expect("an open stream is held")
                    .prev_entry_shots
                    .clear();
            }
            self.archived_views(id, &part, &mut views);
            let held = self.streams.get_mut(&id).expect("an open stream is held");
            let keep_from = held
                .kept
                .last()
                .map_or(window.from, |shot| shot.since.min(window.from));
            held.dwells.forget_before(keep_from);
            parts.push(part);
        }
        let text = words::entry_text(&parts, sentence);
        effects.push(Effect::Entry(Entry {
            sentence,
            row,
            level,
            text,
            pictures,
            views,
        }));
        effects
    }

    /// Emits archived marked views for unpictured earlier screens at most once per call, so timeline tools can
    /// serve them on demand without attaching extra upfront images to the entry itself.
    fn archived_views(&mut self, stream: StreamId, part: &Part, out: &mut Vec<Picture>) {
        let held = self
            .streams
            .get_mut(&stream)
            .expect("an open stream is held");
        for item in &part.unpictured_pointers {
            if held.sent_views.contains(&item.shot) {
                continue;
            }
            if let Some(arch) = held.archived.get(&item.shot) {
                held.sent_views.insert(item.shot);
                out.push(Picture {
                    stream,
                    shot: item.shot,
                    kind: PictureKind::Marked,
                    bytes: Some(arch.marked.clone()),
                });
            }
        }
    }

    /// Adds the pictures of one part, in the order its words number them, and notes its newest screen as shown.
    fn pictures(&mut self, stream: StreamId, part: &Part, out: &mut Vec<Picture>) {
        let params = self.params;
        let held = self
            .streams
            .get_mut(&stream)
            .expect("an open stream is held");
        let from = part.shots.len() - part.pictured;
        held.prev_entry_shots = part.shots[from..].iter().map(|shot| shot.id).collect();
        let places: Vec<_> = part.rings.iter().map(|ring| ring.place).collect();
        for shot in &part.shots[from..] {
            let newest = part.shots.last().is_some_and(|last| last.id == shot.id);
            let marked = if newest && part.marked {
                held.kept_frame.as_ref().and_then(|frame| {
                    compose::marked(frame, &places, params.long_edge, params.encoding).ok()
                })
            } else if !newest {
                held.archived.get(&shot.id).map(|arch| {
                    held.sent_views.insert(shot.id);
                    arch.marked.clone()
                })
            } else {
                None
            };
            let kind = if marked.is_some() {
                PictureKind::Marked
            } else {
                PictureKind::Whole
            };
            out.push(Picture {
                stream,
                shot: shot.id,
                kind,
                bytes: marked,
            });
            held.shown = held.shown.max(Some(shot.id));
        }
        if let (true, Some(frame), Some(last), Some(shot)) = (
            part.has_close_up && part.pictured > 0,
            held.kept_frame.as_ref(),
            places.last(),
            part.shots.last(),
        ) {
            let bytes = compose::close_up(frame, *last, params.close_up, params.encoding).ok();
            out.push(Picture {
                stream,
                shot: shot.id,
                kind: PictureKind::CloseUp,
                bytes,
            });
        }
    }
}

fn hints_of(
    held: &Stream,
    newest_id: Option<ShotId>,
    pictured_slice: &[Shot],
) -> (Vec<UnpicturedPointer>, Vec<TimelineHint>) {
    let unpictured: Vec<_> = held
        .archived
        .iter()
        .filter(|(id, _)| {
            newest_id.is_none_or(|newest| **id < newest)
                && !pictured_slice.iter().any(|shot| shot.id == **id)
        })
        .collect();
    let pointers = unpictured[unpictured
        .len()
        .saturating_sub(MAX_UNPICTURED_POINTER_SHOTS)..]
        .iter()
        .map(|(id, arch)| UnpicturedPointer {
            shot: **id,
            size: arch.size,
            rests: arch
                .rings
                .iter()
                .zip(&arch.pixels)
                .map(|(ring, &px)| (ring.span, px))
                .collect(),
        })
        .collect();
    let unattached: Vec<(usize, &Shot)> = held
        .kept
        .iter()
        .enumerate()
        .filter(|(_, shot)| {
            newest_id.is_none_or(|newest| shot.id < newest)
                && !pictured_slice.iter().any(|shown| shown.id == shot.id)
        })
        .collect();
    let hints = unattached[unattached.len().saturating_sub(MAX_TIMELINE_HINTS)..]
        .iter()
        .map(|(idx, shot)| {
            let until = held
                .kept
                .get(idx + 1)
                .map_or(shot.kept_at, |next| next.since);
            TimelineHint {
                shot: shot.id,
                why: shot.why,
                since: shot.since,
                until,
                had_pointer: held.archived.contains_key(&shot.id),
            }
        })
        .collect();
    (pointers, hints)
}

/// What a sentence finds of one stream.
struct Found {
    unseen: Option<&'static str>,
    /// The screens shown before the sentence that go with it, then those shown during it; oldest first.
    shots: Vec<Shot>,
    /// How many of them were shown before the sentence.
    earlier: usize,
    rings: Vec<Dwell>,
    new_screen: bool,
    changed: bool,
}

impl Found {
    fn of(held: &Stream, window: Span, earlier: usize) -> Self {
        let unseen = held.unseen();
        let shots = align::shots_in(&held.kept, window);
        let before = if let Some(first) = shots.first() {
            let at = held
                .kept
                .iter()
                .position(|shot| shot.id == first.id)
                .unwrap_or(0);
            let candidates: Vec<Shot> = held.kept[..at]
                .iter()
                .copied()
                .filter(|shot| !held.prev_entry_shots.contains(&shot.id))
                .collect();
            candidates[candidates.len().saturating_sub(earlier)..].to_vec()
        } else {
            Vec::new()
        };
        let newest_since = shots.last().map_or(window.from, |shot| shot.since);
        let rested = held.dwells.within(window);
        let on_newest: Vec<Dwell> = rested
            .into_iter()
            .filter(|dwell| dwell.span.to >= newest_since)
            .map(|mut dwell| {
                dwell.span.from = dwell.span.from.max(newest_since);
                dwell
            })
            .collect();
        let rings = on_newest[on_newest.len().saturating_sub(MAX_RINGS)..].to_vec();
        let unshown = |shot: &&Shot| held.shown.is_none_or(|shown| shot.id > shown);
        let seen = unseen.is_none();
        Self {
            unseen,
            new_screen: seen
                && shots
                    .iter()
                    .filter(unshown)
                    .any(|shot| another_screen(shot.why)),
            changed: seen
                && (matches!(held.state, PickState::Moving { .. })
                    || shots
                        .iter()
                        .any(|shot| shot.since > window.from && shot.why != Keep::Refreshed)),
            rings: if seen { rings } else { Vec::new() },
            earlier: before.len(),
            shots: before.into_iter().chain(shots).collect(),
        }
    }

    /// What this window alone would be, were it the only one watched.
    fn facts(&self) -> Facts {
        Facts {
            open: 1,
            blind: usize::from(self.unseen.is_some()),
            new_screen: self.new_screen,
            rested: !self.rings.is_empty(),
            changed: self.changed,
        }
    }

    fn into_part(self, held: &Stream, level: Level, budget: usize, long_edge: u32) -> Part {
        let needs_close_up = !self.rings.is_empty()
            && held
                .kept_frame
                .as_ref()
                .is_some_and(|frame| frame.width().max(frame.height()) > long_edge);
        let pictured = if level == Level::Pictures && self.unseen.is_none() {
            let extra = usize::from(needs_close_up);
            self.shots.len().min(budget.saturating_sub(extra).max(1))
        } else {
            0
        };
        let from = self.shots.len() - pictured;
        let newest_id = self.shots.last().map(|shot| shot.id);
        let pictured_slice = &self.shots[from..];
        let mut earlier_rings = Vec::new();
        for shot in pictured_slice {
            if Some(shot.id) != newest_id
                && let Some(arch) = held.archived.get(&shot.id)
            {
                earlier_rings.push((shot.id, arch.rings.clone()));
            }
        }
        let (unpictured_pointers, timeline_hints) = if self.unseen.is_none() {
            hints_of(held, newest_id, pictured_slice)
        } else {
            (Vec::new(), Vec::new())
        };
        let picture_sizes: Vec<(ShotId, (u32, u32))> = pictured_slice
            .iter()
            .filter_map(|shot| held.shot_sizes.get(&shot.id).map(|&sz| (shot.id, sz)))
            .collect();
        let shot_until: Vec<Option<Ms>> = self
            .shots
            .iter()
            .map(|shot| {
                let idx = held.kept.iter().position(|k| k.id == shot.id)?;
                held.kept.get(idx + 1).map(|next| next.since)
            })
            .collect();
        Part {
            label: held.label.clone(),
            unseen: self.unseen,
            marked: pictured > 0 && !self.rings.is_empty() && held.kept_frame.is_some(),
            has_close_up: pictured > 0 && needs_close_up,
            pictured,
            earlier: self.earlier,
            shots: self.shots,
            shot_until,
            rings: self.rings,
            earlier_rings,
            unpictured_pointers,
            timeline_hints,
            picture_sizes,
            changed: self.changed,
        }
    }
}
