//! Marks drawn on a picture: a hollow ring where the pointer rested, and the number that names it.

use crate::image::Image;

/// A place on a frame, in pixels from its top left corner.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Pixel {
    /// Pixels from the left edge.
    pub x: u32,
    /// Pixels from the top edge.
    pub y: u32,
}

/// The ink of a mark: bright, so it reads on a dark window.
const INK: [u8; 3] = [255, 59, 48];
/// The rim around the ink: white, so the mark reads on a red or dark window too.
const RIM: [u8; 3] = [255, 255, 255];

/// A digit as five columns by seven rows, one byte a row, the high bit of the five on the left.
const DIGITS: [[u8; 7]; 10] = [
    [
        0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110,
    ],
    [
        0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110,
    ],
    [
        0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0b01000, 0b11111,
    ],
    [
        0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110,
    ],
    [
        0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010,
    ],
    [
        0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110,
    ],
    [
        0b00110, 0b01000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110,
    ],
    [
        0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000,
    ],
    [
        0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110,
    ],
    [
        0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00010, 0b01100,
    ],
];

/// Paints every pixel whose distance from the centre, squared, is within the two bounds.
fn band(image: &mut Image, centre: Pixel, inner: i64, outer: i64, colour: [u8; 3]) {
    let (cx, cy) = (i64::from(centre.x), i64::from(centre.y));
    for dy in -outer..=outer {
        for dx in -outer..=outer {
            let squared = dx * dx + dy * dy;
            if squared >= inner * inner && squared <= outer * outer {
                image.paint(cx + dx, cy + dy, colour);
            }
        }
    }
}

/// Draws a hollow ring: what is inside it stays as it was, so the thing pointed at is still read.
///
/// The ring is `radius` pixels to its outer edge and about a sixth of that thick, with a white rim on both sides.
/// Parts that fall outside the frame are not drawn.
pub fn ring(image: &mut Image, centre: Pixel, radius: u32) {
    let outer = i64::from(radius.max(6));
    let ink = (outer / 6).max(2);
    band(image, centre, outer - ink - 2, outer, RIM);
    band(image, centre, outer - ink - 1, outer - 1, INK);
}

/// Draws a fine hollow crosshair reticle centred on `centre`, leaving a clear 20 px square at the target so dense
/// table digits and punctuation underneath are never obscured and edge-clamped crops remain unambiguous.
pub fn reticle(image: &mut Image, centre: Pixel) {
    let (cx, cy) = (i64::from(centre.x), i64::from(centre.y));
    let (gap, arm) = (10_i64, 24_i64);
    for d in gap..=arm {
        for off in -1..=1_i64 {
            let colour = if off == 0 { INK } else { RIM };
            image.paint(cx - d, cy + off, colour);
            image.paint(cx + d, cy + off, colour);
            image.paint(cx + off, cy - d, colour);
            image.paint(cx + off, cy + d, colour);
        }
    }
}

/// Draws a number from 1 to 9 on a filled disc centred on `centre`; any other number draws the disc alone.
///
/// The disc is `radius` pixels wide to its edge; the digit fills about half of it.
pub fn badge(image: &mut Image, centre: Pixel, radius: u32, number: u8) {
    let outer = i64::from(radius.max(7));
    band(image, centre, 0, outer, RIM);
    band(image, centre, 0, outer - 1, INK);
    let Some(rows) = DIGITS.get(usize::from(number)).filter(|_| number != 0) else {
        return;
    };
    let dot = (outer / 5).max(1);
    let (left, top) = (
        i64::from(centre.x) - dot * 5 / 2,
        i64::from(centre.y) - dot * 7 / 2,
    );
    for (row, bits) in (0_i64..).zip(rows) {
        for column in 0..5_i64 {
            if bits & (0b10000 >> column) == 0 {
                continue;
            }
            for y in 0..dot {
                for x in 0..dot {
                    image.paint(left + column * dot + x, top + row * dot + y, RIM);
                }
            }
        }
    }
}
