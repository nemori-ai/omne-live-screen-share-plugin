//! Properties over generated timelines: what is kept, what a sentence is about, and one stream among several.

#![expect(
    clippy::unwrap_used,
    reason = "a helper of a test fails the test by panicking"
)]

use std::collections::BTreeSet;

use screen_kernel::{
    align::{self, Shot},
    image::Image,
    kernel::{Effect, Event, Kernel},
    params::Params,
    pick::Keep,
    units::{Ms, ShotId, Span, StreamId},
};

const A: StreamId = StreamId(1);
const B: StreamId = StreamId(2);
const STEP: u64 = 500;

/// A fixed sequence of numbers: the same on every machine and every run.
struct Sequence(u32);

impl Sequence {
    fn next(&mut self, below: u32) -> u32 {
        self.0 = self.0.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        (self.0 >> 8) % below
    }
}

fn screen(shade: u8) -> Image {
    Image::from_rgba(64, 40, [shade, 255 - shade, shade / 3, 255].repeat(64 * 40)).unwrap()
}

/// One stretch a window shows one screen: which screen, and how many frames it lasts.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
struct Stretch {
    shade: u8,
    frames: u64,
}

fn timeline(numbers: &mut Sequence) -> Vec<Stretch> {
    let count = 2 + numbers.next(7);
    let mut out: Vec<Stretch> = Vec::new();
    for _ in 0..count {
        let mut shade = u8::try_from(20 + numbers.next(6) * 40).unwrap();
        if out.last().is_some_and(|last| last.shade == shade) {
            shade = shade.wrapping_add(17);
        }
        out.push(Stretch {
            shade,
            frames: u64::from(1 + numbers.next(6)),
        });
    }
    out
}

/// Feeds a timeline to a kernel, a frame every 500 ms, and answers each kept screen as (shade, since).
fn kept_of(stretches: &[Stretch], params: Params) -> Vec<(u8, u64, Keep)> {
    let mut kernel = Kernel::new(params);
    kernel.push(Event::StreamOpened {
        stream: A,
        label: "window".to_owned(),
    });
    let mut at = 0;
    let mut kept = Vec::new();
    for stretch in stretches {
        for _ in 0..stretch.frames {
            for effect in kernel.push(Event::Frame {
                stream: A,
                at: Ms(at),
                image: screen(stretch.shade),
            }) {
                if let Effect::Keep(keep) = effect {
                    kept.push((stretch.shade, keep.shot.since.0, keep.shot.why));
                }
            }
            at += STEP;
        }
    }
    kept
}

/// What ought to be kept: the first screen, and every screen that stood still for the settling time.
///
/// With a frame every 500 ms and 700 ms to settle, a screen has settled at its third frame.
fn ought(stretches: &[Stretch], settle_ms: u64) -> Vec<(u8, u64)> {
    let needed = settle_ms.div_ceil(STEP) + 1;
    let mut at = 0;
    let mut out: Vec<(u8, u64)> = Vec::new();
    for (index, stretch) in stretches.iter().enumerate() {
        let settled = index == 0 || stretch.frames >= needed;
        if settled && out.last().is_none_or(|last| last.0 != stretch.shade) {
            out.push((stretch.shade, at));
        }
        at += stretch.frames * STEP;
    }
    out
}

#[test]
fn every_screen_that_stood_still_is_kept_once_and_no_screen_in_passing_is() {
    let mut numbers = Sequence(2184);
    let mut distinct = BTreeSet::new();
    let mut kept_in_all = 0;
    for _ in 0..400 {
        let stretches = timeline(&mut numbers);
        let kept: Vec<(u8, u64)> = kept_of(&stretches, Params::LEAN)
            .into_iter()
            .map(|(shade, since, _)| (shade, since))
            .collect();
        assert_eq!(
            kept,
            ought(&stretches, Params::LEAN.settle_ms),
            "timeline {stretches:?}"
        );
        kept_in_all += kept.len();
        distinct.insert(stretches);
    }
    println!(
        "kept screens: {} distinct timelines, {kept_in_all} screens kept",
        distinct.len()
    );
    assert!(
        distinct.len() > 300,
        "the generator repeats itself: {} distinct",
        distinct.len()
    );
}

#[test]
fn without_the_settling_time_screens_in_passing_are_kept_and_the_check_sees_it() {
    let mut numbers = Sequence(2184);
    let no_settling = Params {
        settle_ms: 0,
        ..Params::LEAN
    };
    let mut wrong = 0;
    for _ in 0..400 {
        let stretches = timeline(&mut numbers);
        let kept: Vec<(u8, u64)> = kept_of(&stretches, no_settling)
            .into_iter()
            .map(|(shade, since, _)| (shade, since))
            .collect();
        if kept != ought(&stretches, Params::LEAN.settle_ms) {
            wrong += 1;
        }
    }
    println!("negative control: {wrong} of 400 timelines keep a screen in passing");
    assert!(wrong > 100, "only {wrong} timelines told the two apart");
}

/// The kept screens a window showed during a stretch of time, found by asking each millisecond.
fn shown_by_asking(shots: &[Shot], window: Span) -> Vec<u32> {
    let mut seen = Vec::new();
    for at in window.from.0..=window.to.0 {
        let Some(shot) = shots.iter().rev().find(|shot| shot.since.0 <= at) else {
            continue;
        };
        if seen.last() != Some(&shot.id.0) {
            seen.push(shot.id.0);
        }
    }
    seen
}

fn shots_and_sentence(numbers: &mut Sequence) -> (Vec<Shot>, Span) {
    let mut since = u64::from(numbers.next(800));
    let mut shots = Vec::new();
    for id in 1..=1 + numbers.next(6) {
        shots.push(Shot {
            id: ShotId(id),
            since: Ms(since),
            kept_at: Ms(since + 700),
            why: Keep::First,
        });
        since += 1 + u64::from(numbers.next(1500));
    }
    let from = u64::from(numbers.next(6000));
    (
        shots,
        Span {
            from: Ms(from),
            to: Ms(from + u64::from(numbers.next(2500))),
        },
    )
}

#[test]
fn a_sentence_is_about_exactly_the_screens_shown_in_its_window_of_time() {
    let mut numbers = Sequence(7);
    let mut distinct = BTreeSet::new();
    for _ in 0..600 {
        let (shots, sentence) = shots_and_sentence(&mut numbers);
        let window = align::window(sentence, Params::LEAN.lead_ms);
        let found: Vec<u32> = align::shots_in(&shots, window)
            .iter()
            .map(|shot| shot.id.0)
            .collect();
        assert_eq!(
            found,
            shown_by_asking(&shots, window),
            "shots {shots:?} sentence {sentence:?}"
        );
        distinct.insert((
            shots.iter().map(|shot| shot.since.0).collect::<Vec<_>>(),
            sentence.from.0,
            sentence.to.0,
        ));
    }
    println!("alignment: {} distinct cases", distinct.len());
    assert!(
        distinct.len() > 500,
        "the generator repeats itself: {} distinct",
        distinct.len()
    );
}

#[test]
fn a_window_that_started_when_the_sentence_ended_would_miss_screens_and_the_check_sees_it() {
    let mut numbers = Sequence(7);
    let mut missed = 0;
    for _ in 0..600 {
        let (shots, sentence) = shots_and_sentence(&mut numbers);
        let right = align::window(sentence, Params::LEAN.lead_ms);
        let wrong = Span {
            from: sentence.to,
            to: sentence.to,
        };
        let found: Vec<u32> = align::shots_in(&shots, wrong)
            .iter()
            .map(|shot| shot.id.0)
            .collect();
        if found != shown_by_asking(&shots, right) {
            missed += 1;
        }
    }
    println!("negative control: {missed} of 600 sentences lose a screen");
    assert!(
        missed > 100,
        "only {missed} cases told the two windows apart"
    );
}

/// Random events of one stream, as (time, what): frames of a few screens, the pointer, and sentences.
fn events(numbers: &mut Sequence, stream: StreamId) -> Vec<Event> {
    let mut at = 0;
    let mut out = vec![Event::StreamOpened {
        stream,
        label: "window".to_owned(),
    }];
    let mut shade = 20;
    for _ in 0..30 + numbers.next(30) {
        at += 100 + u64::from(numbers.next(5)) * 100;
        out.push(match numbers.next(10) {
            0 => {
                shade = u8::try_from(20 + numbers.next(6) * 40).unwrap();
                Event::Frame {
                    stream,
                    at: Ms(at),
                    image: screen(shade),
                }
            }
            1..=4 => Event::Frame {
                stream,
                at: Ms(at),
                image: screen(shade),
            },
            5 | 6 => Event::Pointer {
                stream,
                sample: screen_kernel::dwell::Sample {
                    at: Ms(at),
                    place: Some(screen_kernel::units::Place::new(5000, 5000)),
                },
            },
            7 => Event::SpeechStart { at: Ms(at) },
            8 => Event::SpeechEnd { at: Ms(at) },
            _ => Event::Blind {
                stream,
                at: Ms(at),
                why: screen_kernel::pick::Blind::Paused,
            },
        });
    }
    out
}

fn run(events: &[Event], also: &[Event]) -> Vec<Effect> {
    let mut kernel = Kernel::new(Params::FULL);
    for event in also {
        kernel.push(event.clone());
    }
    events
        .iter()
        .flat_map(|event| kernel.push(event.clone()))
        .collect()
}

#[test]
fn the_same_events_give_the_same_effects_and_one_stream_is_the_same_beside_a_closed_one() {
    let mut numbers = Sequence(63);
    let mut distinct = BTreeSet::new();
    let mut entries = 0;
    for _ in 0..200 {
        let timeline = events(&mut numbers, A);
        let alone = run(&timeline, &[]);
        assert_eq!(
            run(&timeline, &[]),
            alone,
            "the same events gave different effects"
        );
        // Another window that was opened and closed again: byte for byte, it must be as if it never was.
        let beside_closed = [
            Event::StreamOpened {
                stream: B,
                label: "other".to_owned(),
            },
            Event::Pointer {
                stream: B,
                sample: screen_kernel::dwell::Sample {
                    at: Ms(0),
                    place: None,
                },
            },
            Event::StreamClosed { stream: B },
        ];
        assert_eq!(
            run(&timeline, &beside_closed),
            alone,
            "a closed window changed what one stream gives"
        );
        entries += alone
            .iter()
            .filter(|effect| matches!(effect, Effect::Entry(_)))
            .count();
        distinct.insert(format!("{timeline:?}"));
    }
    println!(
        "one stream: {} distinct timelines, {entries} entries",
        distinct.len()
    );
    assert!(
        distinct.len() > 190,
        "the generator repeats itself: {} distinct",
        distinct.len()
    );
    assert!(
        entries > 200,
        "too few sentences ended to say anything: {entries}"
    );
}

#[test]
fn a_window_left_open_beside_it_does_change_what_is_given_and_the_check_sees_it() {
    let mut numbers = Sequence(63);
    let mut told_apart = 0;
    for _ in 0..200 {
        let timeline = events(&mut numbers, A);
        let beside_open = [
            Event::StreamOpened {
                stream: B,
                label: "other".to_owned(),
            },
            Event::Frame {
                stream: B,
                at: Ms(0),
                image: screen(200),
            },
        ];
        if run(&timeline, &beside_open) != run(&timeline, &[]) {
            told_apart += 1;
        }
    }
    println!("negative control: {told_apart} of 200 timelines differ beside a window left open");
    assert!(
        told_apart > 100,
        "only {told_apart} timelines told a second window apart from none"
    );
}
