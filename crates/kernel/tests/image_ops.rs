//! The picture work under the kernel: frames, scaling, marks and encodings.

#![expect(
    clippy::unwrap_used,
    reason = "a helper of a test fails the test by panicking"
)]

use screen_kernel::{
    draw::{self, Pixel},
    encode::{self, Encoding},
    image::{Image, ImageError, MAX_SIDE},
    scale,
};

fn solid(width: u32, height: u32, colour: [u8; 4]) -> Image {
    let pixels = usize::try_from(width * height).unwrap();
    Image::from_rgba(width, height, colour.repeat(pixels)).unwrap()
}

fn pixel(image: &Image, x: u32, y: u32) -> [u8; 4] {
    let at = usize::try_from((y * image.width() + x) * 4).unwrap();
    image.rgba()[at..at + 4].try_into().unwrap()
}

/// A frame whose every pixel differs from its neighbours, from a fixed sequence.
fn noisy(width: u32, height: u32) -> Image {
    let mut state = 0x2184_u32;
    let mut rgba = Vec::new();
    for _ in 0..width * height {
        state = state.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        rgba.extend_from_slice(&[
            state.to_le_bytes()[1],
            state.to_le_bytes()[2],
            state.to_le_bytes()[3],
            255,
        ]);
    }
    Image::from_rgba(width, height, rgba).unwrap()
}

fn png_of(width: u32, height: u32, colour: png::ColorType, data: &[u8]) -> Vec<u8> {
    let mut out = Vec::new();
    let mut encoder = png::Encoder::new(&mut out, width, height);
    encoder.set_color(colour);
    encoder.set_depth(png::BitDepth::Eight);
    encoder
        .write_header()
        .unwrap()
        .write_image_data(data)
        .unwrap();
    out
}

#[test]
fn a_frame_is_its_size_and_four_bytes_a_pixel() {
    assert_eq!(Image::from_rgba(0, 3, vec![]), Err(ImageError::Empty));
    assert_eq!(Image::from_rgba(3, 0, vec![]), Err(ImageError::Empty));
    assert_eq!(
        Image::from_rgba(2, 2, vec![0; 15]),
        Err(ImageError::Length {
            expected: 16,
            got: 15
        })
    );
    assert_eq!(
        Image::from_rgba(MAX_SIDE + 1, 1, vec![]),
        Err(ImageError::TooLarge {
            width: MAX_SIDE + 1,
            height: 1
        })
    );
    let frame = Image::from_rgba(2, 1, vec![1, 2, 3, 4, 5, 6, 7, 8]).unwrap();
    assert_eq!(
        (frame.width(), frame.height(), frame.rgba().len()),
        (2, 1, 8)
    );
    assert_eq!(format!("{frame:?}"), "Image(2x1)");
}

#[test]
fn a_png_of_any_colour_type_becomes_rgba() {
    let rgba = Image::from_png(&png_of(
        2,
        1,
        png::ColorType::Rgba,
        &[1, 2, 3, 4, 5, 6, 7, 8],
    ))
    .unwrap();
    assert_eq!(rgba.rgba(), [1, 2, 3, 4, 5, 6, 7, 8]);
    let rgb = Image::from_png(&png_of(2, 1, png::ColorType::Rgb, &[1, 2, 3, 5, 6, 7])).unwrap();
    assert_eq!(rgb.rgba(), [1, 2, 3, 255, 5, 6, 7, 255]);
    let grey = Image::from_png(&png_of(2, 1, png::ColorType::Grayscale, &[9, 200])).unwrap();
    assert_eq!(grey.rgba(), [9, 9, 9, 255, 200, 200, 200, 255]);
    let grey_alpha =
        Image::from_png(&png_of(1, 1, png::ColorType::GrayscaleAlpha, &[9, 40])).unwrap();
    assert_eq!(grey_alpha.rgba(), [9, 9, 9, 40]);
    let broken = Image::from_png(b"not a png").unwrap_err();
    assert!(matches!(broken, ImageError::Png(_)), "got {broken:?}");
    assert!(
        broken.to_string().starts_with("frame is no readable png: "),
        "got {broken}"
    );
}

#[test]
fn a_frame_that_fits_is_returned_as_it_is() {
    let frame = noisy(40, 30);
    assert_eq!(scale::fit_long_edge(&frame, 40), frame);
    assert_eq!(scale::fit_long_edge(&frame, 4000), frame);
}

#[test]
fn scaling_keeps_the_shape_and_makes_the_longer_side_the_one_asked() {
    let sizes = |width, height, long| {
        let scaled = scale::fit_long_edge(&solid(width, height, [7, 7, 7, 255]), long);
        (scaled.width(), scaled.height())
    };
    assert_eq!(sizes(2560, 1600, 1280), (1280, 800));
    assert_eq!(sizes(1600, 2560, 1280), (800, 1280));
    assert_eq!(sizes(1000, 3, 10), (10, 1));
    assert_eq!(sizes(1001, 333, 100), (100, 33));
}

#[test]
fn each_scaled_pixel_is_the_average_of_the_pixels_under_it() {
    // Two by two blocks of a 4x2 frame: (0 + 100 + 50 + 50) / 4 and (255 * 4) / 4.
    let rows = [[0_u8, 100, 255, 255], [50, 50, 255, 255]];
    let rgba: Vec<u8> = rows
        .iter()
        .flatten()
        .flat_map(|&v| [v, v, v, 255])
        .collect();
    let halved = scale::fit_long_edge(&Image::from_rgba(4, 2, rgba).unwrap(), 2);
    assert_eq!((halved.width(), halved.height()), (2, 1));
    assert_eq!(halved.rgba(), [50, 50, 50, 255, 255, 255, 255, 255]);
    // Three samples into two: each output covers one and a half inputs.
    let thirds = Image::from_rgba(
        3,
        1,
        [0_u8, 90, 180]
            .iter()
            .flat_map(|&v| [v, v, v, 255])
            .collect(),
    )
    .unwrap();
    let two = scale::fit_long_edge(&thirds, 2);
    assert_eq!(two.rgba(), [30, 30, 30, 255, 150, 150, 150, 255]);
}

#[test]
fn a_frame_of_one_colour_scales_to_that_colour_at_every_size() {
    let frame = solid(97, 61, [12, 200, 77, 255]);
    for long in [1, 2, 7, 33, 64, 96] {
        let scaled = scale::fit_long_edge(&frame, long);
        assert!(
            scaled
                .rgba()
                .chunks_exact(4)
                .all(|p| p == [12, 200, 77, 255]),
            "long edge {long} changed a pixel"
        );
    }
}

#[test]
fn a_ring_is_hollow_and_stays_inside_the_frame() {
    let mut frame = solid(80, 80, [10, 10, 10, 255]);
    draw::ring(&mut frame, Pixel { x: 40, y: 40 }, 18);
    assert_eq!(
        pixel(&frame, 40, 40),
        [10, 10, 10, 255],
        "the centre is not painted"
    );
    assert_eq!(
        pixel(&frame, 40 + 16, 40),
        [255, 59, 48, 255],
        "the ink is at the radius"
    );
    assert_eq!(
        pixel(&frame, 40 + 18, 40),
        [255, 255, 255, 255],
        "the rim is outside the ink"
    );
    assert_eq!(
        pixel(&frame, 40 + 20, 40),
        [10, 10, 10, 255],
        "nothing is painted beyond the radius"
    );
    let mut corner = solid(20, 20, [10, 10, 10, 255]);
    draw::ring(&mut corner, Pixel { x: 0, y: 0 }, 18);
    assert_eq!(corner.rgba().len(), 20 * 20 * 4);
    assert_eq!(pixel(&corner, 16, 0), [255, 59, 48, 255]);
}

#[test]
fn a_badge_carries_its_digit_and_each_digit_draws_differently() {
    let drawn = |number| {
        let mut frame = solid(40, 40, [10, 10, 10, 255]);
        draw::badge(&mut frame, Pixel { x: 20, y: 20 }, 12, number);
        frame
    };
    let blank = drawn(0);
    assert_eq!(
        pixel(&blank, 20, 20),
        [255, 59, 48, 255],
        "without a digit the disc is all ink"
    );
    let frames: Vec<Image> = (1..=9).map(drawn).collect();
    for (index, frame) in frames.iter().enumerate() {
        assert_ne!(*frame, blank, "digit {} drew nothing", index + 1);
        for other in &frames[index + 1..] {
            assert_ne!(frame, other, "two digits drew the same");
        }
    }
    assert_eq!(
        drawn(10),
        blank,
        "a number that is no digit draws the disc alone"
    );
}

#[test]
fn a_frame_encodes_as_jpeg_and_as_webp_that_loses_nothing() {
    let frame = noisy(64, 48);
    let jpeg = encode::encode(&frame, Encoding::Jpeg { quality: 82 }).unwrap();
    assert_eq!(jpeg[..2], [0xff, 0xd8], "a jpeg starts with its marker");
    let worse = encode::encode(&frame, Encoding::Jpeg { quality: 20 }).unwrap();
    assert!(
        worse.len() < jpeg.len(),
        "a lower quality is smaller: {} < {}",
        worse.len(),
        jpeg.len()
    );
    let webp = encode::encode(&frame, Encoding::WebpLossless).unwrap();
    assert_eq!((&webp[..4], &webp[8..12]), (&b"RIFF"[..], &b"WEBP"[..]));
    let mut decoder = image_webp::WebPDecoder::new(std::io::Cursor::new(&webp)).unwrap();
    let mut back = vec![0; decoder.output_buffer_size().unwrap()];
    decoder.read_image(&mut back).unwrap();
    assert_eq!(back, frame.rgba(), "lossless webp gives the pixels back");
    assert_eq!(Encoding::Jpeg { quality: 82 }.media_type(), "image/jpeg");
    assert_eq!(Encoding::WebpLossless.media_type(), "image/webp");
}
