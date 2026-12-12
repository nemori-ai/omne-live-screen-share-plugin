//! What a way shows when a hand-over carries the entry of the sentence before as well, as the plugin's source
//! declares: the earlier entry comes first, with its own words and pictures.

#![expect(
    clippy::unwrap_used,
    reason = "a helper of a test fails the test by panicking"
)]

use screen_eval::way::{self, Way};

/// A frame of one flat colour, as a PNG.
fn frame(shade: u8) -> Vec<u8> {
    let mut bytes = Vec::new();
    let mut encoder = png::Encoder::new(&mut bytes, 320, 200);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    let mut writer = encoder.write_header().unwrap();
    writer
        .write_image_data(&[shade, shade / 2, 255 - shade, 255].repeat(320 * 200))
        .unwrap();
    drop(writer);
    bytes
}

/// One screen talked about, then another: the second sentence is the one that asks.
const CLIP: &str = "open 1 Shop
frame 1 0 a
frame 1 500 a
speech-start 600
speech-end 1500
frame 1 2000 b
frame 1 2500 b
frame 1 3000 b
frame 1 3500 b
speech-start 3600
speech-end 4500
";

fn shown(way: Way, carry: usize) -> way::Shown {
    let held = |name: &str| match name {
        "a" => Some(frame(20)),
        "b" => Some(frame(200)),
        _ => None,
    };
    way::shown_carrying(way, CLIP, &held, way::span(3600, 4500), carry).unwrap()
}

#[test]
fn alone_the_asking_entry_brings_nothing_from_before() {
    let alone = shown(Way::Full, 1);
    assert_eq!(alone.before, []);
    assert_eq!(alone.pictures.len(), 1);
    assert!(alone.text.contains("screen #2"), "{}", alone.text);
}

#[test]
fn carrying_two_brings_the_entry_before_with_its_words_and_its_picture() {
    let alone = shown(Way::Full, 1);
    let two = shown(Way::Full, 2);
    assert_eq!((&two.text, &two.pictures), (&alone.text, &alone.pictures));
    let [(words, pictures)] = two.before.as_slice() else {
        panic!("one entry before, not {}", two.before.len());
    };
    assert!(words.contains("screen #1"), "{words}");
    assert_eq!(pictures.len(), 1);
    assert_ne!(
        pictures, &two.pictures,
        "the picture of the screen before, not of this one"
    );
}

#[test]
fn carrying_more_than_there_are_brings_what_there_is() {
    assert_eq!(shown(Way::Full, 5).before.len(), 1);
}

#[test]
fn the_control_without_pictures_carries_the_words_of_the_entry_before_and_no_picture() {
    let control = shown(Way::LeanText, 2);
    let [(words, pictures)] = control.before.as_slice() else {
        panic!("one entry before");
    };
    assert!(words.contains("screen #1"), "{words}");
    assert_eq!((pictures.len(), control.pictures.len()), (0, 0));
}

#[test]
fn the_ways_that_replay_no_kernel_carry_nothing() {
    for way in [Way::Blind, Way::Every] {
        assert_eq!(shown(way, 2).before, []);
    }
}
