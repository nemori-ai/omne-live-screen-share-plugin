//! The prime preset: an entry also carries the screens the window showed before the sentence.

#![expect(
    clippy::unwrap_used,
    reason = "a helper of a test fails the test by panicking"
)]

use screen_kernel::{
    dwell::Sample,
    image::Image,
    kernel::{Effect, Entry, Event, Kernel, PictureKind},
    params::Params,
    units::{Ms, Place, StreamId},
};

const W: u32 = 320;
const H: u32 = 200;
const A: StreamId = StreamId(1);

/// A screen: a flat colour that tells screens apart, so two screens differ in every cell.
fn screen(shade: u8) -> Image {
    Image::from_rgba(
        W,
        H,
        [shade, shade / 2, 255 - shade, 255].repeat(usize::try_from(W * H).unwrap()),
    )
    .unwrap()
}

/// The same frame every 500 ms over a stretch, both ends included.
fn hold(kernel: &mut Kernel, from: u64, to: u64, image: &Image) {
    for at in (from..=to).step_by(500) {
        kernel.push(Event::Frame {
            stream: A,
            at: Ms(at),
            image: image.clone(),
        });
    }
}

fn say(kernel: &mut Kernel, from: u64, to: u64) -> Entry {
    kernel.push(Event::SpeechStart { at: Ms(from) });
    kernel
        .push(Event::SpeechEnd { at: Ms(to) })
        .into_iter()
        .find_map(|effect| {
            if let Effect::Entry(entry) = effect {
                Some(entry)
            } else {
                None
            }
        })
        .unwrap()
}

fn screens(entry: &Entry) -> Vec<u32> {
    entry
        .pictures
        .iter()
        .filter(|picture| picture.kind == PictureKind::Whole)
        .map(|picture| picture.shot.0)
        .collect()
}

/// Three screens browsed silently, then a question asked on the third.
fn silent_then_ask(params: Params) -> Entry {
    let mut kernel = Kernel::new(params);
    kernel.push(Event::StreamOpened {
        stream: A,
        label: "Shop".to_owned(),
    });
    hold(&mut kernel, 0, 2000, &screen(10));
    hold(&mut kernel, 2500, 6000, &screen(90));
    hold(&mut kernel, 6500, 10_000, &screen(170));
    say(&mut kernel, 9000, 10_000)
}

/// Three screens, one after another, each talked about once it stands; the entries of the three sentences.
fn three_screens(params: Params) -> [Entry; 3] {
    let mut kernel = Kernel::new(params);
    kernel.push(Event::StreamOpened {
        stream: A,
        label: "Shop".to_owned(),
    });
    hold(&mut kernel, 0, 2000, &screen(10));
    let first = say(&mut kernel, 1000, 2000);
    hold(&mut kernel, 2500, 6000, &screen(90));
    let second = say(&mut kernel, 5000, 6000);
    hold(&mut kernel, 6500, 10_000, &screen(170));
    let third = say(&mut kernel, 9000, 10_000);
    [first, second, third]
}

#[test]
fn prime_carries_silent_earlier_screens_and_deduplicates_the_previous_entrys_pictures() {
    let silent = silent_then_ask(Params::PRIME);
    assert_eq!(screens(&silent), [1, 2, 3]);

    let [first, second, third] = three_screens(Params::PRIME);
    assert_eq!(screens(&first), [1], "the first screen has none before it");
    assert_eq!(screens(&second), [2], "#1 was just pictured in `first`");
    assert_eq!(
        screens(&third),
        [1, 3],
        "#2 was just pictured in `second`, while #1 aged out of carry=2 and returns"
    );
}

#[test]
fn an_earlier_screen_is_named_as_one_with_its_size_and_when_it_was_shown() {
    let entry = silent_then_ask(Params::PRIME);
    assert!(
        entry.text.contains(
            "picture 1: screen #1 (first screen), 320×200 px, an earlier screen, shown from 9.0s before to 6.5s before"
        ),
        "{}",
        entry.text
    );
    assert!(
        entry
            .text
            .contains("picture 3: screen #3 (new screen), 320×200 px, shown since 2.5s before"),
        "{}",
        entry.text
    );
}

#[test]
fn lean_and_full_carry_only_the_screens_of_the_sentence_and_index_earlier_ones() {
    for params in [Params::LEAN, Params::FULL] {
        let [first, second, third] = three_screens(params);
        assert_eq!(
            [screens(&first), screens(&second), screens(&third)],
            [vec![1], vec![2], vec![3]]
        );
        assert!(!third.text.contains("an earlier screen"), "{}", third.text);
        assert!(
            third.text.contains("timeline screens not attached above")
                && third.text.contains("#1 ("),
            "{}",
            third.text
        );
    }
}

#[test]
fn with_room_for_fewer_pictures_the_oldest_are_the_ones_left_out() {
    let entry = silent_then_ask(Params {
        max_pictures: 2,
        ..Params::PRIME
    });
    assert_eq!(screens(&entry), [2, 3]);
    assert!(
        entry.text.contains("picture 1: screen #2") && entry.text.contains("picture 2: screen #3"),
        "{}",
        entry.text
    );
}

#[test]
fn no_more_earlier_screens_are_carried_than_the_preset_asks_for() {
    let entry = silent_then_ask(Params {
        earlier: 1,
        ..Params::PRIME
    });
    assert_eq!(screens(&entry), [2, 3]);
}

#[test]
fn a_screen_shown_during_the_sentence_is_not_also_carried_as_an_earlier_one() {
    let mut kernel = Kernel::new(Params::PRIME);
    kernel.push(Event::StreamOpened {
        stream: A,
        label: "Shop".to_owned(),
    });
    hold(&mut kernel, 0, 2000, &screen(10));
    hold(&mut kernel, 2500, 5000, &screen(90));
    // The sentence starts on screen #2 and ends on screen #3: both are its own, and only #1 is before it.
    kernel.push(Event::SpeechStart { at: Ms(5200) });
    hold(&mut kernel, 5500, 8000, &screen(170));
    let entry = kernel
        .push(Event::SpeechEnd { at: Ms(8100) })
        .into_iter()
        .find_map(|effect| {
            if let Effect::Entry(entry) = effect {
                Some(entry)
            } else {
                None
            }
        })
        .unwrap();
    assert_eq!(screens(&entry), [1, 2, 3]);
    assert_eq!(
        entry.text.matches("an earlier screen").count(),
        1,
        "{}",
        entry.text
    );
}

#[test]
fn a_pointer_rest_on_an_earlier_screen_does_not_bleed_into_a_new_screen_after_a_cut() {
    let mut kernel = Kernel::new(Params::PRIME);
    kernel.push(Event::StreamOpened {
        stream: A,
        label: "Shop".to_owned(),
    });
    hold(&mut kernel, 0, 1000, &screen(10));
    let spot = Some(Place::new(2500, 7500));
    for at in (500..=1500).step_by(100) {
        kernel.push(Event::Pointer {
            stream: A,
            sample: Sample {
                at: Ms(at),
                place: spot,
            },
        });
    }
    // Screen switches at 2000 ms while the pointer lingers only 100 ms (< min_ms) on the new screen before leaving.
    kernel.push(Event::Frame {
        stream: A,
        at: Ms(2000),
        image: screen(180),
    });
    kernel.push(Event::Pointer {
        stream: A,
        sample: Sample {
            at: Ms(2100),
            place: spot,
        },
    });
    kernel.push(Event::Pointer {
        stream: A,
        sample: Sample {
            at: Ms(2150),
            place: None,
        },
    });
    hold(&mut kernel, 2500, 3500, &screen(180));
    let entry = say(&mut kernel, 2200, 3500);
    // Earlier screen #1 carries its archived ring; newest screen #2 has no false ring bled across the transition.
    assert_eq!(
        entry
            .pictures
            .iter()
            .map(|p| (p.shot.0, p.kind))
            .collect::<Vec<_>>(),
        [(1, PictureKind::Marked), (2, PictureKind::Whole)],
        "{}",
        entry.text
    );
}
