//! What the agent asked to be told about: every cell of the table of what can be set, taken and happen.

use screen_kernel::{
    image::Image,
    kernel::{Effect, Event, Gone, Kernel, Watching},
    params::Params,
    units::{Ms, StreamId, WatchId},
};

const W: u32 = 320;
const H: u32 = 200;
const A: StreamId = StreamId(1);
const B: StreamId = StreamId(2);
const ONE: WatchId = WatchId(1);
const TWO: WatchId = WatchId(2);

/// A screen: a flat colour, so two screens differ in every cell.
fn screen(shade: u8) -> Image {
    Image::from_rgba(
        W,
        H,
        [shade, shade / 2, 255 - shade, 255].repeat(usize::try_from(W * H).expect("a screen")),
    )
    .expect("a screen")
}

fn open(kernel: &mut Kernel, stream: StreamId) {
    kernel.push(Event::StreamOpened {
        stream,
        label: "A window".to_owned(),
    });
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

fn watch(kernel: &mut Kernel, id: WatchId, stream: StreamId, ms: u64) -> Vec<Effect> {
    kernel.push(Event::Watch {
        id,
        stream,
        what: Watching::Still { ms: Ms(ms) },
    })
}

/// Only what happened to the watches, in order: the screens kept along the way are another question.
fn watched(effects: &[Effect]) -> Vec<&Effect> {
    effects
        .iter()
        .filter(|effect| matches!(effect, Effect::WatchHit { .. } | Effect::WatchGone { .. }))
        .collect()
}

fn hit(id: WatchId, stream: StreamId, at: u64, shot: Option<u32>) -> Effect {
    Effect::WatchHit {
        id,
        stream,
        shot: shot.map(screen_kernel::units::ShotId),
        at: Ms(at),
    }
}

fn gone(id: WatchId, why: Gone) -> Effect {
    Effect::WatchGone { id, why }
}

/// A call with a window open and one screen on it since the start.
fn watching() -> (Kernel, Image) {
    let mut kernel = Kernel::new(Params::LEAN);
    let one = screen(10);
    open(&mut kernel, A);
    frame(&mut kernel, A, 0, &one);
    (kernel, one)
}

#[test]
fn setting_a_watch_on_a_window_says_nothing_by_itself() {
    let (mut kernel, _) = watching();
    assert_eq!(watch(&mut kernel, ONE, A, 2000), []);
}

#[test]
fn a_window_that_stops_changing_for_long_enough_says_so_once() {
    let (mut kernel, one) = watching();
    watch(&mut kernel, ONE, A, 2000);
    // Not yet: a second and a half of the same screen is not the two seconds asked for.
    assert_eq!(
        watched(&hold(&mut kernel, A, 500, 1500, &one)),
        Vec::<&Effect>::new()
    );
    let effects = frame(&mut kernel, A, 2000, &one);
    assert_eq!(watched(&effects), [&hit(ONE, A, 2000, Some(1))]);
    // And only once: the watch is over, not waiting for the window to move again.
    assert_eq!(
        watched(&hold(&mut kernel, A, 2500, 6000, &one)),
        Vec::<&Effect>::new()
    );
}

#[test]
fn a_window_that_keeps_changing_never_says_so() {
    let (mut kernel, _) = watching();
    watch(&mut kernel, ONE, A, 2000);
    let mut effects = Vec::new();
    for (turn, at) in (500..=8000).step_by(500).enumerate() {
        let shade = u8::try_from(turn % 200).expect("a shade");
        effects.extend(frame(&mut kernel, A, at, &screen(20 + shade)));
    }
    assert_eq!(watched(&effects), Vec::<&Effect>::new());
}

#[test]
fn a_watch_set_while_the_window_was_already_still_says_so_on_the_next_frame() {
    let (mut kernel, one) = watching();
    hold(&mut kernel, A, 500, 9000, &one);
    watch(&mut kernel, ONE, A, 2000);
    let effects = frame(&mut kernel, A, 9500, &one);
    assert_eq!(watched(&effects), [&hit(ONE, A, 9500, Some(1))]);
}

#[test]
fn two_watches_of_one_window_both_say_so_each_at_its_own_length() {
    let (mut kernel, one) = watching();
    watch(&mut kernel, ONE, A, 1000);
    watch(&mut kernel, TWO, A, 3000);
    assert_eq!(
        watched(&frame(&mut kernel, A, 1000, &one)),
        [&hit(ONE, A, 1000, Some(1))]
    );
    assert_eq!(
        watched(&hold(&mut kernel, A, 1500, 2500, &one)),
        Vec::<&Effect>::new()
    );
    assert_eq!(
        watched(&frame(&mut kernel, A, 3000, &one)),
        [&hit(TWO, A, 3000, Some(1))]
    );
}

#[test]
fn a_watch_of_one_window_says_nothing_of_another() {
    let (mut kernel, one) = watching();
    let other = screen(200);
    open(&mut kernel, B);
    frame(&mut kernel, B, 0, &other);
    watch(&mut kernel, ONE, B, 2000);
    // A is still all this while; B is the one watched, and it is still too, so only B says so.
    let effects = hold(&mut kernel, A, 500, 4000, &one);
    assert_eq!(watched(&effects), Vec::<&Effect>::new());
    let effects = hold(&mut kernel, B, 500, 2000, &other);
    assert_eq!(watched(&effects), [&hit(ONE, B, 2000, Some(2))]);
}

#[test]
fn setting_another_watch_under_the_same_number_replaces_it_and_says_so() {
    let (mut kernel, one) = watching();
    watch(&mut kernel, ONE, A, 1000);
    assert_eq!(
        watch(&mut kernel, ONE, A, 5000),
        [gone(ONE, Gone::Replaced)]
    );
    // The one that was replaced does not happen at its own length; the new one does at its.
    assert_eq!(
        watched(&hold(&mut kernel, A, 500, 4500, &one)),
        Vec::<&Effect>::new()
    );
    assert_eq!(
        watched(&frame(&mut kernel, A, 5000, &one)),
        [&hit(ONE, A, 5000, Some(1))]
    );
}

#[test]
fn taking_a_watch_back_says_so_and_it_never_happens() {
    let (mut kernel, one) = watching();
    watch(&mut kernel, ONE, A, 2000);
    assert_eq!(
        kernel.push(Event::Unwatch { id: ONE }),
        [gone(ONE, Gone::Taken)]
    );
    assert_eq!(
        watched(&hold(&mut kernel, A, 500, 6000, &one)),
        Vec::<&Effect>::new()
    );
}

#[test]
fn taking_back_a_watch_that_was_never_set_does_nothing() {
    let (mut kernel, _) = watching();
    assert_eq!(kernel.push(Event::Unwatch { id: ONE }), []);
}

#[test]
fn a_watch_of_a_window_no_longer_watched_is_said_to_be_over_not_left_waiting() {
    let (mut kernel, _) = watching();
    watch(&mut kernel, ONE, A, 2000);
    watch(&mut kernel, TWO, A, 9000);
    let effects = kernel.push(Event::StreamClosed { stream: A });
    assert_eq!(
        watched(&effects),
        [&gone(ONE, Gone::Ended), &gone(TWO, Gone::Ended)]
    );
}

#[test]
fn closing_one_window_leaves_a_watch_of_another_alone() {
    let (mut kernel, _) = watching();
    let other = screen(200);
    open(&mut kernel, B);
    frame(&mut kernel, B, 0, &other);
    watch(&mut kernel, TWO, B, 2000);
    assert_eq!(
        watched(&kernel.push(Event::StreamClosed { stream: A })),
        Vec::<&Effect>::new()
    );
    assert_eq!(
        watched(&hold(&mut kernel, B, 500, 2000, &other)),
        [&hit(TWO, B, 2000, Some(2))]
    );
}

#[test]
fn a_window_that_cannot_be_seen_is_not_still_it_is_unseen() {
    let (mut kernel, one) = watching();
    watch(&mut kernel, ONE, A, 2000);
    // The person paused the share. Time passes and no frame comes: nothing can be said of the window.
    let effects = kernel.push(Event::Blind {
        stream: A,
        at: Ms(1000),
        why: screen_kernel::pick::Blind::Paused,
    });
    assert_eq!(watched(&effects), Vec::<&Effect>::new());
    // It is still waiting, not over: when frames come back and the window is seen to hold still for the two
    // seconds asked for — counted from the frame that came back, not from before the pause — it happens.
    assert_eq!(
        watched(&hold(&mut kernel, A, 9000, 11_000, &one)),
        [&hit(ONE, A, 11_000, Some(1))]
    );
}

#[test]
fn still_for_exactly_as_long_as_asked_is_long_enough_and_a_moment_less_is_not() {
    let (mut kernel, one) = watching();
    watch(&mut kernel, ONE, A, 2000);
    // One millisecond short of the two seconds asked for: not yet.
    assert_eq!(
        watched(&frame(&mut kernel, A, 1999, &one)),
        Vec::<&Effect>::new()
    );
    // Exactly the two seconds: now.
    assert_eq!(
        watched(&frame(&mut kernel, A, 2000, &one)),
        [&hit(ONE, A, 2000, Some(1))]
    );
}

#[test]
fn a_stretch_nobody_could_see_does_not_count_towards_being_still() {
    let (mut kernel, one) = watching();
    watch(&mut kernel, ONE, A, 1000);
    hold(&mut kernel, A, 500, 2000, &one);
    // It happened at 1000 already, so set another and pause: the window shows the same screen either side.
    watch(&mut kernel, TWO, A, 1000);
    kernel.push(Event::Blind {
        stream: A,
        at: Ms(3000),
        why: screen_kernel::pick::Blind::Paused,
    });
    // Back after four seconds on the same screen. It was not seen to hold still for any of them.
    assert_eq!(
        watched(&frame(&mut kernel, A, 7000, &one)),
        Vec::<&Effect>::new()
    );
    assert_eq!(
        watched(&frame(&mut kernel, A, 7500, &one)),
        Vec::<&Effect>::new()
    );
    // A second of being seen to hold still, and now it is said.
    assert_eq!(
        watched(&frame(&mut kernel, A, 8000, &one)),
        [&hit(TWO, A, 8000, Some(1))]
    );
}

#[test]
fn the_three_presets_send_pictures_of_one_size() {
    // Measured over seven models, not chosen: at 960 the lean way answers worse than the full one on four of
    // them, and at 1280 it does on none. The presets differ in what they send, not in how large it is.
    assert_eq!(Params::LEAN.long_edge, 1280);
    assert_eq!(Params::FULL.long_edge, 1280);
    assert_eq!(Params::PRIME.long_edge, 1280);
}
