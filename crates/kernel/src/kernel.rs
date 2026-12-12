//! The kernel: events of the device in, what to keep and what to show for each sentence out.

use std::{collections::BTreeMap, fmt};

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
    units::{Ms, ShotId, Span, StreamId, WatchId},
    words::{self, Part},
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
    /// The pictures, in the order the words number them.
    pub pictures: Vec<Picture>,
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
    /// The frame in hand differs from the newest kept screen.
    newer: bool,
    dwells: Dwells,
    /// The newest kept screen a picture of which went with an entry.
    shown: Option<ShotId>,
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
            newer: false,
            dwells: Dwells::new(params.resting),
            shown: None,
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
        let shot = Shot {
            id: ShotId(self.next_shot),
            since,
            kept_at: at,
            why,
        };
        self.next_shot += 1;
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
        for ((id, each), own) in found.into_iter().zip(levels) {
            let part = each.into_part(&self.streams[&id], own, budget);
            if part.pictured > 0 {
                self.pictures(id, &part, &mut pictures);
            }
            self.streams
                .get_mut(&id)
                .expect("an open stream is held")
                .dwells
                .forget_before(window.from);
            parts.push(part);
        }
        let text = words::entry_text(&parts, sentence);
        effects.push(Effect::Entry(Entry {
            sentence,
            row,
            level,
            text,
            pictures,
        }));
        effects
    }

    /// Adds the pictures of one part, in the order its words number them, and notes its newest screen as shown.
    fn pictures(&mut self, stream: StreamId, part: &Part, out: &mut Vec<Picture>) {
        let params = self.params;
        let held = self
            .streams
            .get_mut(&stream)
            .expect("an open stream is held");
        let from = part.shots.len() - part.pictured;
        let places: Vec<_> = part.rings.iter().map(|ring| ring.place).collect();
        for shot in &part.shots[from..] {
            let newest = part.shots.last().is_some_and(|last| last.id == shot.id);
            let marked = (newest && part.marked)
                .then_some(held.kept_frame.as_ref())
                .flatten()
                .and_then(|frame| {
                    compose::marked(frame, &places, params.long_edge, params.encoding).ok()
                });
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
            part.marked && part.pictured > 0,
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
        let before = align::shots_before(&held.kept, &shots, earlier);
        let newest_since = shots.last().map_or(window.from, |shot| shot.since);
        let rested = held.dwells.within(window);
        let on_newest: Vec<Dwell> = rested
            .into_iter()
            .filter(|dwell| dwell.span.to >= newest_since)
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

    fn into_part(self, held: &Stream, level: Level, budget: usize) -> Part {
        let pictured = if level == Level::Pictures && self.unseen.is_none() {
            let marked = usize::from(!self.rings.is_empty());
            self.shots.len().min(budget.saturating_sub(marked).max(1))
        } else {
            0
        };
        Part {
            label: held.label.clone(),
            unseen: self.unseen,
            marked: pictured > 0 && !self.rings.is_empty() && held.kept_frame.is_some(),
            pictured,
            earlier: self.earlier,
            shots: self.shots,
            rings: self.rings,
            changed: self.changed,
        }
    }
}
