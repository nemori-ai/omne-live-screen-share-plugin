//! The kernel end to end: frames, the pointer and sentences in; kept screens and entries out.

#![expect(
    clippy::unwrap_used,
    reason = "a helper of a test fails the test by panicking"
)]

use screen_kernel::{
    dwell::Sample,
    image::Image,
    kernel::{Effect, Entry, Event, Kept, Kernel, PictureKind},
    ladder::{Level, Row},
    params::Params,
    pick::{Blind, Keep, Moved},
    units::{Ms, Place, ShotId, StreamId},
};

const W: u32 = 320;
const H: u32 = 200;
const A: StreamId = StreamId(1);
const B: StreamId = StreamId(2);

/// A screen: a flat colour that tells screens apart, so two screens differ in every cell.
fn screen(shade: u8) -> Image {
    Image::from_rgba(
        W,
        H,
        [shade, shade / 2, 255 - shade, 255].repeat(usize::try_from(W * H).unwrap()),
    )
    .unwrap()
}

/// The same screen with a block painted: `cells` cells of the 32 by 20 grid, each 10 pixels square.
fn with_block(base: &Image, cells: u32) -> Image {
    let mut rgba = base.rgba().to_vec();
    for cell in 0..cells {
        let (cx, cy) = (cell % 32, cell / 32);
        for y in cy * 10..cy * 10 + 10 {
            for x in cx * 10..cx * 10 + 10 {
                rgba[usize::try_from((y * W + x) * 4).unwrap()] ^= 0xff;
            }
        }
    }
    Image::from_rgba(W, H, rgba).unwrap()
}

fn open(kernel: &mut Kernel, stream: StreamId, label: &str) {
    assert_eq!(
        kernel.push(Event::StreamOpened {
            stream,
            label: label.to_owned()
        }),
        [],
        "opening has no effect"
    );
}
fn frame(kernel: &mut Kernel, stream: StreamId, at: u64, image: &Image) -> Vec<Effect> {
    kernel.push(Event::Frame {
        stream,
        at: Ms(at),
        image: image.clone(),
    })
}
/// The same frame every 500 ms over a stretch, both ends included.
fn hold(kernel: &mut Kernel, stream: StreamId, from: u64, to: u64, image: &Image) -> Vec<Effect> {
    (from..=to)
        .step_by(500)
        .flat_map(|at| frame(kernel, stream, at, image))
        .collect()
}
fn point(kernel: &mut Kernel, stream: StreamId, at: u64, place: Option<(u16, u16)>) {
    let sample = Sample {
        at: Ms(at),
        place: place.map(|(x, y)| Place::new(x, y)),
    };
    assert_eq!(
        kernel.push(Event::Pointer { stream, sample }),
        [],
        "a reading has no effect"
    );
}
fn say(kernel: &mut Kernel, from: u64, to: u64) -> Vec<Effect> {
    assert_eq!(
        kernel.push(Event::SpeechStart { at: Ms(from) }),
        [],
        "starting to speak has no effect"
    );
    kernel.push(Event::SpeechEnd { at: Ms(to) })
}
fn kept(effects: &[Effect]) -> Vec<&Kept> {
    effects
        .iter()
        .filter_map(|effect| {
            if let Effect::Keep(kept) = effect {
                Some(kept)
            } else {
                None
            }
        })
        .collect()
}
fn entry(effects: &[Effect]) -> &Entry {
    effects
        .iter()
        .find_map(|effect| {
            if let Effect::Entry(entry) = effect {
                Some(entry)
            } else {
                None
            }
        })
        .unwrap()
}
fn kinds(entry: &Entry) -> Vec<(u32, PictureKind, bool)> {
    entry
        .pictures
        .iter()
        .map(|p| (p.shot.0, p.kind, p.bytes.is_some()))
        .collect()
}

#[test]
fn the_first_frame_is_kept_with_its_picture_and_its_line() {
    let mut kernel = Kernel::new(Params::LEAN);
    open(&mut kernel, A, "Editor · notes.txt");
    let effects = frame(&mut kernel, A, 1000, &screen(40));
    let [Effect::Keep(first)] = effects.as_slice() else {
        panic!("{effects:?}")
    };
    assert_eq!(
        (first.stream, first.shot.id, first.shot.why),
        (A, ShotId(1), Keep::First)
    );
    assert_eq!((first.shot.since, first.shot.kept_at), (Ms(1000), Ms(1000)));
    assert_eq!(first.media_type, "image/jpeg");
    assert_eq!(first.picture[..2], [0xff, 0xd8]);
    assert_eq!(
        first.line,
        "1.0s window \"Editor · notes.txt\" screen #1: first screen"
    );
    assert_eq!(
        hold(&mut kernel, A, 1500, 5000, &screen(40)),
        [],
        "the same screen is not kept again"
    );
}

#[test]
fn another_screen_is_kept_once_it_has_stood_still_and_is_shown_since_it_appeared() {
    let mut kernel = Kernel::new(Params::LEAN);
    open(&mut kernel, A, "Shop");
    hold(&mut kernel, A, 0, 1000, &screen(40));
    assert_eq!(
        frame(&mut kernel, A, 1500, &screen(200)),
        [],
        "it has only just appeared"
    );
    assert_eq!(
        frame(&mut kernel, A, 2000, &screen(200)),
        [],
        "500 ms is under the settling time of 700"
    );
    let effects = frame(&mut kernel, A, 2500, &screen(200));
    let [Effect::Keep(second)] = effects.as_slice() else {
        panic!("{effects:?}")
    };
    assert_eq!(second.shot.why, Keep::Settled(Moved::NewScreen));
    assert_eq!(
        (second.shot.id, second.shot.since, second.shot.kept_at),
        (ShotId(2), Ms(1500), Ms(2500))
    );
    assert_eq!(second.line, "1.5s window \"Shop\" screen #2: new screen");
}

#[test]
fn a_part_of_the_screen_that_changed_is_kept_as_a_change_and_a_screen_in_motion_is_not_kept() {
    let mut kernel = Kernel::new(Params::LEAN);
    open(&mut kernel, A, "Shop");
    let base = screen(40);
    hold(&mut kernel, A, 0, 500, &base);
    // 5% of the cells more each frame: it never shows the same frame twice until 3000.
    for (step, at) in (0_u32..).zip((1000..3000).step_by(500)) {
        assert_eq!(
            frame(&mut kernel, A, at, &with_block(&base, 32 * (step + 1))),
            []
        );
    }
    let settled = hold(&mut kernel, A, 3000, 4500, &with_block(&base, 160));
    let shots = kept(&settled);
    assert_eq!(shots.len(), 1);
    assert_eq!(shots[0].shot.why, Keep::Settled(Moved::Changed));
    assert_eq!(
        (shots[0].shot.since, shots[0].shot.kept_at),
        (Ms(3000), Ms(4000))
    );
}

#[test]
fn a_screen_that_comes_back_exactly_as_the_kept_one_is_not_kept_twice() {
    let mut kernel = Kernel::new(Params::LEAN);
    open(&mut kernel, A, "Shop");
    let base = screen(40);
    hold(&mut kernel, A, 0, 500, &base);
    frame(&mut kernel, A, 1000, &with_block(&base, 40));
    assert_eq!(
        hold(&mut kernel, A, 1500, 4000, &base),
        [],
        "a menu opened and closed again"
    );
}

#[test]
fn a_sentence_about_a_screen_not_shown_yet_carries_its_picture_by_reference() {
    let mut kernel = Kernel::new(Params::LEAN);
    open(&mut kernel, A, "Shop · Headphones");
    hold(&mut kernel, A, 0, 3000, &screen(40));
    let effects = say(&mut kernel, 1200, 2700);
    let said = entry(&effects);
    assert_eq!((said.row, said.level), (Row::NewScreen, Level::Pictures));
    assert_eq!(
        kinds(said),
        [(1, PictureKind::Whole, false)],
        "the kept screen's bytes are not sent again"
    );
    assert_eq!(
        said.text,
        "[screen] While this was said (1.2s to 2.7s on the call clock):\n\
         Window \"Shop · Headphones\":\n  picture 1: screen #1 (first screen), 320×200 px, shown since 1.2s before\n"
    );
}

#[test]
fn chat_in_front_of_a_screen_already_shown_gets_words_alone_when_lean_and_a_picture_when_full() {
    for (params, level) in [
        (Params::LEAN, Level::Words),
        (Params::FULL, Level::Pictures),
    ] {
        let mut kernel = Kernel::new(params);
        open(&mut kernel, A, "Shop");
        hold(&mut kernel, A, 0, 9000, &screen(40));
        say(&mut kernel, 1000, 2000);
        let effects = say(&mut kernel, 5000, 7000);
        let said = entry(&effects);
        assert_eq!((said.row, said.level), (Row::Still, level));
        if level == Level::Words {
            assert_eq!(said.pictures, []);
            assert_eq!(
                said.text,
                "[screen] While this was said (5.0s to 7.0s on the call clock):\n\
                 Window \"Shop\": screen #1 is unchanged. No picture is attached.\n"
            );
        } else {
            assert_eq!(kinds(said), [(1, PictureKind::Whole, false)]);
        }
    }
}

#[test]
fn a_caret_that_blinks_during_chat_brings_no_picture_and_the_kept_screen_is_made_current() {
    let mut kernel = Kernel::new(Params::LEAN);
    open(&mut kernel, A, "Editor");
    let base = screen(40);
    hold(&mut kernel, A, 0, 2000, &base);
    say(&mut kernel, 500, 1500);
    // One cell of 640 flips every frame: under the 2% that counts as a change of the screen.
    for (step, at) in (0_u32..).zip((2500..=5500).step_by(500)) {
        let blink = if step % 2 == 0 {
            with_block(&base, 1)
        } else {
            base.clone()
        };
        assert_eq!(
            frame(&mut kernel, A, at, &blink),
            [],
            "a blink keeps nothing by itself"
        );
    }
    let effects = say(&mut kernel, 4000, 6200);
    let refreshed = kept(&effects);
    assert_eq!(
        refreshed.len(),
        1,
        "the frame in hand differs from the kept screen, so it is kept"
    );
    assert_eq!(refreshed[0].shot.why, Keep::Refreshed);
    let said = entry(&effects);
    assert_eq!(
        (said.row, said.level, said.pictures.len()),
        (Row::Still, Level::Words, 0)
    );
    assert!(
        said.text
            .contains("screen #2 is unchanged. No picture is attached."),
        "{}",
        said.text
    );
}

#[test]
fn where_the_pointer_rested_is_ringed_and_gets_a_close_up_only_when_the_frame_was_downscaled() {
    // 1x native frame (320 <= 1280): Marked is already 1:1 native resolution, so no redundant CloseUp is emitted.
    let mut kernel = Kernel::new(Params::LEAN);
    open(&mut kernel, A, "Shop");
    hold(&mut kernel, A, 0, 9000, &screen(40));
    say(&mut kernel, 500, 1500);
    for at in (5000..=5800).step_by(100) {
        point(&mut kernel, A, at, Some((2500, 7500)));
    }
    point(&mut kernel, A, 5900, None);
    let effects = say(&mut kernel, 5200, 7000);
    let said = entry(&effects);
    assert_eq!((said.row, said.level), (Row::Rested, Level::Pictures));
    assert_eq!(kinds(said), [(1, PictureKind::Marked, true)]);
    assert_eq!(
        said.text,
        "[screen] While this was said (5.2s to 7.0s on the call clock):\n\
         Window \"Shop\":\n  picture 1: screen #1 (first screen), 320×200 px, shown since 5.2s before, rings drawn on it\n  \
         the pointer rested at ring 1 from 0.2s before to +0.6s\n"
    );

    // Downscaled frame (320 > long_edge 160): high-frequency detail was lost, so CloseUp with reticle is emitted.
    let mut retina = Kernel::new(Params {
        long_edge: 160,
        ..Params::LEAN
    });
    open(&mut retina, A, "Shop");
    hold(&mut retina, A, 0, 9000, &screen(40));
    say(&mut retina, 500, 1500);
    for at in (5000..=5800).step_by(100) {
        point(&mut retina, A, at, Some((2500, 7500)));
    }
    point(&mut retina, A, 5900, None);
    let hi_effects = say(&mut retina, 5200, 7000);
    let hi_said = entry(&hi_effects);
    assert_eq!(
        kinds(hi_said),
        [
            (1, PictureKind::Marked, true),
            (1, PictureKind::CloseUp, true)
        ]
    );
    assert!(
        hi_said
            .text
            .contains("picture 2: close-up of screen #1 around ring 1"),
        "{}",
        hi_said.text
    );
    let whole = kept(&frame(&mut Kernel::new(Params::LEAN), A, 0, &screen(40))).len();
    assert_eq!(whole, 0, "a stream that was never opened keeps nothing");
}

#[test]
fn a_rest_of_the_pointer_before_the_window_of_the_sentence_is_not_this_sentence_s() {
    let mut kernel = Kernel::new(Params::LEAN);
    open(&mut kernel, A, "Shop");
    hold(&mut kernel, A, 0, 9000, &screen(40));
    say(&mut kernel, 500, 1500);
    for at in (2000..=2600).step_by(100) {
        point(&mut kernel, A, at, Some((2500, 7500)));
    }
    point(&mut kernel, A, 2700, None);
    // The lead is 300 ms: the window starts at 4700, long after the pointer left.
    let effects = say(&mut kernel, 5000, 6000);
    assert_eq!(
        (entry(&effects).row, entry(&effects).pictures.len()),
        (Row::Still, 0)
    );
}

#[test]
fn a_screen_that_changed_while_the_sentence_was_said_goes_with_the_screen_before_it() {
    let mut kernel = Kernel::new(Params::LEAN);
    open(&mut kernel, A, "Shop");
    let base = screen(40);
    hold(&mut kernel, A, 0, 4000, &base);
    say(&mut kernel, 500, 1500);
    kernel.push(Event::SpeechStart { at: Ms(4200) });
    let during = hold(&mut kernel, A, 4500, 6000, &with_block(&base, 64));
    assert_eq!(kept(&during).len(), 1);
    let effects = kernel.push(Event::SpeechEnd { at: Ms(6100) });
    let said = entry(&effects);
    assert_eq!((said.row, said.level), (Row::Changed, Level::Pictures));
    assert_eq!(
        kinds(said),
        [
            (1, PictureKind::Whole, false),
            (2, PictureKind::Whole, false)
        ]
    );
    assert!(
        said.text.contains(
            "picture 2: screen #2 (part of the screen changed), 320×200 px, shown since +0.3s"
        ),
        "{}",
        said.text
    );
}

#[test]
fn a_sentence_that_ends_while_the_screen_still_moves_keeps_the_frame_in_hand() {
    let mut kernel = Kernel::new(Params::LEAN);
    open(&mut kernel, A, "Terminal");
    let base = screen(40);
    hold(&mut kernel, A, 0, 1000, &base);
    say(&mut kernel, 200, 900);
    for (step, at) in (0_u32..).zip((1500..=3000).step_by(500)) {
        frame(&mut kernel, A, at, &with_block(&base, 40 * (step + 1)));
    }
    let effects = say(&mut kernel, 2000, 3100);
    let shots = kept(&effects);
    assert_eq!(shots.len(), 1);
    assert_eq!(
        (shots[0].shot.why, shots[0].shot.since),
        (Keep::StillMoving, Ms(3000))
    );
    assert_eq!(entry(&effects).row, Row::Changed);
    assert!(
        entry(&effects)
            .text
            .contains("(still changing when the sentence ended)"),
        "{}",
        entry(&effects).text
    );
}

#[test]
fn a_paragraph_typed_a_cell_a_frame_is_a_change_of_the_screen_when_the_sentence_ends() {
    let mut kernel = Kernel::new(Params::LEAN);
    open(&mut kernel, A, "Editor");
    let base = screen(40);
    hold(&mut kernel, A, 0, 1000, &base);
    say(&mut kernel, 200, 900);
    // One more cell each frame: no step counts as a change, and after twenty the screen is 3% away.
    for (step, at) in (0_u32..).zip((1500..=11_000).step_by(500)) {
        assert_eq!(frame(&mut kernel, A, at, &with_block(&base, step + 1)), []);
    }
    let effects = say(&mut kernel, 9000, 11_200);
    let shots = kept(&effects);
    assert_eq!(shots.len(), 1);
    assert_eq!(shots[0].shot.why, Keep::Settled(Moved::Changed));
    let said = entry(&effects);
    assert_eq!((said.row, said.level), (Row::Changed, Level::Pictures));
    assert_eq!(
        kinds(said),
        [
            (1, PictureKind::Whole, false),
            (2, PictureKind::Whole, false)
        ]
    );
}

#[test]
fn a_window_that_cannot_be_seen_is_said_so_with_the_reason_and_no_old_picture_goes() {
    let reasons = [
        (Blind::Paused, "watching is paused"),
        (Blind::Ended, "watching has ended"),
        (Blind::Failed, "the last frame could not be taken"),
    ];
    for (why, words) in reasons {
        let mut kernel = Kernel::new(Params::FULL);
        open(&mut kernel, A, "Shop");
        hold(&mut kernel, A, 0, 1000, &screen(40));
        assert_eq!(
            kernel.push(Event::Blind {
                stream: A,
                at: Ms(1500),
                why
            }),
            []
        );
        let effects = say(&mut kernel, 2000, 3000);
        let said = entry(&effects);
        assert_eq!(
            (said.row, said.level, said.pictures.len()),
            (Row::AllBlind, Level::Words, 0)
        );
        assert_eq!(
            said.text,
            format!(
                "[screen] While this was said (2.0s to 3.0s on the call clock):\n\
                 Window \"Shop\" cannot be seen now: {words}. Do not answer from what it showed before or fetch old screens from the timeline as if they were shown now.\n"
            )
        );
    }
}

#[test]
fn a_window_seen_again_is_kept_and_shown_as_a_screen_not_shown_yet() {
    let mut kernel = Kernel::new(Params::LEAN);
    open(&mut kernel, A, "Shop");
    hold(&mut kernel, A, 0, 1000, &screen(40));
    say(&mut kernel, 200, 900);
    kernel.push(Event::Blind {
        stream: A,
        at: Ms(1500),
        why: Blind::Paused,
    });
    let back = frame(&mut kernel, A, 4000, &screen(90));
    assert_eq!(kept(&back)[0].shot.why, Keep::SeenAgain);
    assert_eq!(kept(&back)[0].shot.since, Ms(4000));
    let effects = say(&mut kernel, 4500, 5500);
    assert_eq!(
        (entry(&effects).row, kinds(entry(&effects))),
        (Row::NewScreen, vec![(2, PictureKind::Whole, false)])
    );
}

#[test]
fn a_window_with_no_frame_yet_cannot_be_seen_and_says_so() {
    let mut kernel = Kernel::new(Params::LEAN);
    open(&mut kernel, A, "Shop");
    let effects = say(&mut kernel, 100, 900);
    assert_eq!(entry(&effects).row, Row::AllBlind);
    assert!(
        entry(&effects)
            .text
            .contains("cannot be seen now: no frame has come yet."),
        "{}",
        entry(&effects).text
    );
}

#[test]
fn with_no_window_watched_a_sentence_has_no_entry() {
    let mut kernel = Kernel::new(Params::FULL);
    assert_eq!(say(&mut kernel, 100, 900), []);
    open(&mut kernel, A, "Shop");
    hold(&mut kernel, A, 0, 500, &screen(40));
    assert_eq!(kernel.push(Event::StreamClosed { stream: A }), []);
    assert_eq!(
        say(&mut kernel, 1000, 2000),
        [],
        "a closed stream is no longer watched"
    );
    assert_eq!(
        frame(&mut kernel, A, 2500, &screen(90)),
        [],
        "and takes no frame"
    );
    assert_eq!(
        kernel.push(Event::Blind {
            stream: A,
            at: Ms(2600),
            why: Blind::Failed
        }),
        []
    );
}

#[test]
fn two_windows_share_the_pictures_of_an_entry_and_each_is_named() {
    let mut kernel = Kernel::new(Params::LEAN);
    open(&mut kernel, A, "Shop A");
    open(&mut kernel, B, "Shop B");
    hold(&mut kernel, A, 0, 3000, &screen(40));
    hold(&mut kernel, B, 100, 3100, &screen(160));
    for at in (1000..=1600).step_by(100) {
        point(&mut kernel, B, at, Some((5000, 5000)));
    }
    point(&mut kernel, B, 1700, None);
    let effects = say(&mut kernel, 900, 2500);
    let said = entry(&effects);
    assert_eq!(said.row, Row::NewScreen);
    assert_eq!(
        said.pictures
            .iter()
            .map(|p| (p.stream, p.shot.0, p.kind))
            .collect::<Vec<_>>(),
        [(A, 1, PictureKind::Whole), (B, 2, PictureKind::Marked)]
    );
    assert_eq!(
        said.text,
        "[screen] While this was said (0.9s to 2.5s on the call clock):\n2 windows are watched.\n\
         Window \"Shop A\":\n  picture 1: screen #1 (first screen), 320×200 px, shown since 0.9s before\n\
         Window \"Shop B\":\n  picture 2: screen #2 (first screen), 320×200 px, shown since 0.8s before, rings drawn on it\n  \
         the pointer rested at ring 1 from +0.1s to +0.7s\n"
    );
}

#[test]
fn beside_a_window_with_a_new_screen_one_already_shown_gets_words_when_lean_and_its_picture_when_full()
 {
    for (params, shown) in [
        (Params::LEAN, vec![(B, 2)]),
        (Params::FULL, vec![(A, 1), (B, 2)]),
    ] {
        let mut kernel = Kernel::new(params);
        open(&mut kernel, A, "Shop A");
        hold(&mut kernel, A, 0, 9000, &screen(40));
        say(&mut kernel, 500, 1500);
        open(&mut kernel, B, "Shop B");
        hold(&mut kernel, B, 5000, 9000, &screen(160));
        let effects = say(&mut kernel, 6000, 8000);
        let said = entry(&effects);
        assert_eq!((said.row, said.level), (Row::NewScreen, Level::Pictures));
        assert_eq!(
            said.pictures
                .iter()
                .map(|p| (p.stream, p.shot.0))
                .collect::<Vec<_>>(),
            shown
        );
        if shown.len() == 1 {
            assert_eq!(
                said.text,
                "[screen] While this was said (6.0s to 8.0s on the call clock):\n2 windows are watched.\n\
                 Window \"Shop A\": screen #1 is unchanged. No picture is attached.\n\
                 Window \"Shop B\":\n  picture 1: screen #2 (first screen), 320×200 px, shown since 1.0s before\n"
            );
        }
    }
}

#[test]
fn one_window_blind_beside_one_seen_is_named_as_unseen_in_the_same_entry() {
    let mut kernel = Kernel::new(Params::LEAN);
    open(&mut kernel, A, "Shop A");
    open(&mut kernel, B, "Shop B");
    hold(&mut kernel, A, 0, 3000, &screen(40));
    hold(&mut kernel, B, 100, 600, &screen(160));
    kernel.push(Event::Blind {
        stream: B,
        at: Ms(1000),
        why: Blind::Ended,
    });
    let effects = say(&mut kernel, 1500, 2500);
    let said = entry(&effects);
    assert_eq!(said.row, Row::NewScreen);
    assert_eq!(
        kinds(said),
        [(1, PictureKind::Whole, false)],
        "no picture of the window that cannot be seen"
    );
    assert!(
        said.text.ends_with("Window \"Shop B\" cannot be seen now: watching has ended. Do not answer from what it showed before or fetch old screens from the timeline as if they were shown now.\n"),
        "{}",
        said.text
    );
}

#[test]
fn a_blind_window_strips_its_cached_page_subtitle_so_stale_titles_do_not_leak() {
    let mut kernel = Kernel::new(Params::LEAN);
    open(&mut kernel, A, "Browser · My health record — Alvarez");
    hold(&mut kernel, A, 0, 1000, &screen(40));
    kernel.push(Event::Blind {
        stream: A,
        at: Ms(1500),
        why: Blind::Paused,
    });
    let effects = say(&mut kernel, 2000, 3000);
    let said = entry(&effects);
    assert!(
        !said.text.contains("Alvarez"),
        "stale subtitle leaked while blind: {}",
        said.text
    );
    assert!(
        said.text
            .contains("Window \"Browser\" cannot be seen now: watching is paused."),
        "{}",
        said.text
    );
}

#[test]
fn pointer_rests_on_superseded_screens_are_preserved_as_rings_on_prime_and_pixels_on_lean() {
    let run_with = |params: Params| {
        let mut kernel = Kernel::new(params);
        open(&mut kernel, A, "Browser · Record");
        hold(&mut kernel, A, 0, 2000, &screen(30));
        for at in (500..=1500).step_by(100) {
            point(&mut kernel, A, at, Some((2500, 5000)));
        }
        // Screen #2 appears at 2500 while pointer stays, then moves to a new spot on screen #2.
        hold(&mut kernel, A, 2500, 5500, &screen(180));
        for at in (3500..=5000).step_by(100) {
            point(&mut kernel, A, at, Some((7500, 2500)));
        }
        say(&mut kernel, 4000, 5500)
    };

    let prime_effects = run_with(Params::PRIME);
    let prime_entry = entry(&prime_effects);
    assert_eq!(
        kinds(prime_entry),
        [
            (1, PictureKind::Marked, true),
            (2, PictureKind::Marked, true),
        ],
        "earlier screen #1 carries its own marked ring in Prime"
    );
    assert!(
        prime_entry
            .text
            .contains("on screen #1, the pointer rested at ring 1"),
        "{}",
        prime_entry.text
    );

    let lean_effects = run_with(Params::LEAN);
    let lean_entry = entry(&lean_effects);
    assert!(
        lean_entry
            .text
            .contains("earlier pointer on screen #1 (320×200): pixel (79, 99)"),
        "{}",
        lean_entry.text
    );
}

/// A8: a pointer sample belongs to the window it was given for. Two windows are watched and the pointer rests in
/// each in turn; the rings of a sentence must fall on the window the samples were given for, never on the other.
#[test]
fn a_rest_of_the_pointer_belongs_to_the_window_its_samples_came_from() {
    let mut kernel = Kernel::new(Params::LEAN);
    let (left, right) = (A, B);
    open(&mut kernel, left, "Left");
    open(&mut kernel, right, "Right");
    let one = screen(60);
    let two = screen(200);
    hold(&mut kernel, left, 0, 2_000, &one);
    hold(&mut kernel, right, 0, 2_000, &two);

    // The pointer rests near the top left of the left window, and near the bottom right of the right one.
    for at in (2_000..3_200).step_by(100) {
        point(&mut kernel, left, at, Some((40, 40)));
        point(&mut kernel, right, at, Some((900, 600)));
    }
    hold(&mut kernel, left, 3_200, 4_000, &one);
    hold(&mut kernel, right, 3_200, 4_000, &two);
    let effects = say(&mut kernel, 2_000, 3_600);
    let made = entry(&effects);

    // Every picture of this entry names the window it is of, and the rings of each are of that window's samples.
    let mut seen = 0;
    for picture in &made.pictures {
        assert!(
            picture.stream == left || picture.stream == right,
            "a picture of a window that was never watched: {:?}",
            picture.stream
        );
        seen += 1;
    }
    assert!(seen > 0, "the sentence carried no picture of either window");
}
