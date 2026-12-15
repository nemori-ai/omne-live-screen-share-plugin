//! The pictures of an entry: the whole window scaled, the same with the places pointed at ringed, and a close-up.

use crate::{
    draw::{self, Pixel},
    encode::{self, EncodeError, Encoding},
    image::{Image, index},
    scale,
    units::{Place, WHOLE},
};

/// How many rests of the pointer one picture marks at most: the digits a badge can carry and still be told apart.
pub const MAX_RINGS: usize = 3;

/// The pixel of a frame a place falls on.
fn pixel_of(image: &Image, place: Place) -> Pixel {
    let along = |part: u16, side: u32| {
        let at = u64::from(part) * u64::from(side.saturating_sub(1)) / u64::from(WHOLE);
        u32::try_from(at).expect("a pixel inside a frame fits u32")
    };
    Pixel {
        x: along(place.x, image.width()),
        y: along(place.y, image.height()),
    }
}

/// The whole window, scaled so its longer side is `long_edge`, and encoded.
///
/// # Errors
///
/// When the encoder refuses the frame.
pub fn whole(image: &Image, long_edge: u32, encoding: Encoding) -> Result<Vec<u8>, EncodeError> {
    encode::encode(&scale::fit_long_edge(image, long_edge), encoding)
}

/// A marked picture together with its scaled dimensions and the pixel centre of each drawn ring.
pub(crate) struct MarkedPicture {
    pub(crate) bytes: Vec<u8>,
    pub(crate) size: (u32, u32),
    pub(crate) pixels: Vec<(u32, u32)>,
}

/// The whole window scaled, with a ring and its number at each place the pointer rested, oldest first.
///
/// At most [`MAX_RINGS`] places are marked: the newest ones.
///
/// # Errors
///
/// When the encoder refuses the frame.
pub fn marked(
    image: &Image,
    places: &[Place],
    long_edge: u32,
    encoding: Encoding,
) -> Result<Vec<u8>, EncodeError> {
    marked_with_pixels(image, places, long_edge, encoding).map(|made| made.bytes)
}

/// Like [`marked`], also returning the scaled picture's `(width, height)` and the pixel `(x, y)` of each marked ring.
///
/// # Errors
///
/// When the encoder refuses the frame.
pub(crate) fn marked_with_pixels(
    image: &Image,
    places: &[Place],
    long_edge: u32,
    encoding: Encoding,
) -> Result<MarkedPicture, EncodeError> {
    let mut picture = scale::fit_long_edge(image, long_edge);
    let size = (picture.width(), picture.height());
    let radius = (picture.width().max(picture.height()) / 45).max(12);
    let newest = &places[places.len().saturating_sub(MAX_RINGS)..];
    let mut pixels = Vec::with_capacity(newest.len());
    for (number, place) in (1_u8..).zip(newest) {
        let centre = pixel_of(&picture, *place);
        pixels.push((centre.x, centre.y));
        draw::ring(&mut picture, centre, radius);
        let badge = Pixel {
            x: (centre.x + radius + radius / 3).min(picture.width().saturating_sub(1)),
            y: centre.y.saturating_sub(radius + radius / 3),
        };
        draw::badge(&mut picture, badge, radius / 2, number);
    }
    Ok(MarkedPicture {
        bytes: encode::encode(&picture, encoding)?,
        size,
        pixels,
    })
}

/// A square of the frame around a place, at the frame's own size: what is small in the whole window is read here.
///
/// The square is `side` pixels, moved to stay inside the frame; a frame smaller than the square is taken whole.
///
/// # Errors
///
/// When the encoder refuses the frame.
pub fn close_up(
    image: &Image,
    place: Place,
    side: u32,
    encoding: Encoding,
) -> Result<Vec<u8>, EncodeError> {
    let centre = pixel_of(image, place);
    let (width, height) = (side.clamp(1, image.width()), side.clamp(1, image.height()));
    let left = centre
        .x
        .saturating_sub(width / 2)
        .min(image.width() - width);
    let top = centre
        .y
        .saturating_sub(height / 2)
        .min(image.height() - height);
    let mut rgba = Vec::with_capacity(index(width) * index(height) * 4);
    for y in top..top + height {
        let row = image.row(y);
        rgba.extend_from_slice(&row[index(left) * 4..index(left + width) * 4]);
    }
    let mut crop = Image::sized(width, height, rgba);
    draw::reticle(
        &mut crop,
        Pixel {
            x: centre.x - left,
            y: centre.y - top,
        },
    );
    encode::encode(&crop, encoding)
}
