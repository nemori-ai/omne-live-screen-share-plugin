//! The prime preset: an entry also carries the screens the window showed before the sentence.

#![expect(
    clippy::unwrap_used,
    reason = "a helper of a test fails the test by panicking"
)]

use screen_kernel::{
    image::Image,
    kernel::{Effect, Entry, Event, Kernel, PictureKind},
    params::Params,
    units::{Ms, StreamId},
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
fn prime_carries_the_screens_shown_before_the_sentence_oldest_first() {
    let [first, second, third] = three_screens(Params::PRIME);
    assert_eq!(screens(&first), [1], "the first screen has none before it");
    assert_eq!(screens(&second), [1, 2]);
    assert_eq!(screens(&third), [1, 2, 3]);
}

#[test]
fn an_earlier_screen_is_named_as_one_with_when_it_was_shown() {
    let [_, _, third] = three_screens(Params::PRIME);
    assert!(
        third.text.contains(
            "picture 1: screen #1 (first screen), an earlier screen, shown from 9.0s before to 6.5s before"
        ),
        "{}",
        third.text
    );
    assert!(
        third
            .text
            .contains("picture 3: screen #3 (new screen), shown since 2.5s before"),
        "{}",
        third.text
    );
}

#[test]
fn lean_and_full_carry_only_the_screens_of_the_sentence() {
    for params in [Params::LEAN, Params::FULL] {
        let [first, second, third] = three_screens(params);
        assert_eq!(
            [screens(&first), screens(&second), screens(&third)],
            [vec![1], vec![2], vec![3]]
        );
        assert!(!third.text.contains("earlier screen"), "{}", third.text);
    }
}

#[test]
fn with_room_for_fewer_pictures_the_oldest_are_the_ones_left_out() {
    let [_, _, third] = three_screens(Params {
        max_pictures: 2,
        ..Params::PRIME
    });
    assert_eq!(screens(&third), [2, 3]);
    assert!(
        third.text.contains("picture 1: screen #2") && third.text.contains("picture 2: screen #3"),
        "{}",
        third.text
    );
}

#[test]
fn no_more_earlier_screens_are_carried_than_the_preset_asks_for() {
    let [_, _, third] = three_screens(Params {
        earlier: 1,
        ..Params::PRIME
    });
    assert_eq!(screens(&third), [2, 3]);
}

#[test]
fn a_screen_shown_during_the_sentence_is_not_also_carried_as_an_earlier_one() {
    let mut kernel = Kernel::new(Params::PRIME);
    kernel.push(Event::StreamOpened {
        stream: A,
        label: "Shop".to_owned(),
    });
    hold(&mut kernel, 0, 2000, &screen(10));
    say(&mut kernel, 1000, 2000);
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
