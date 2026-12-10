//! Encoding a frame as a picture that is kept or shown.

use std::{error::Error, fmt};

use jpeg_encoder::{ColorType, Encoder, SamplingFactor};

use crate::image::Image;

/// How a kept or shown frame is encoded.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[non_exhaustive]
pub enum Encoding {
    /// JPEG at a quality from 1 to 100, colour not subsampled so small text keeps its edges.
    Jpeg {
        /// The quality, clamped to 1..=100.
        quality: u8,
    },
    /// WebP without loss.
    WebpLossless,
}

impl Encoding {
    /// The media type of what this encoding gives.
    pub fn media_type(self) -> &'static str {
        match self {
            Self::Jpeg { .. } => "image/jpeg",
            Self::WebpLossless => "image/webp",
        }
    }
}

/// An encoder refused a frame.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EncodeError(String);

impl fmt::Display for EncodeError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "the frame could not be encoded: {}", self.0)
    }
}

impl Error for EncodeError {}

fn jpeg(image: &Image, quality: u8) -> Result<Vec<u8>, EncodeError> {
    let side = |pixels: u32| {
        u16::try_from(pixels)
            .map_err(|_| EncodeError(format!("a side of {pixels} is too long for jpeg")))
    };
    let mut out = Vec::new();
    let mut encoder = Encoder::new(&mut out, quality.clamp(1, 100));
    encoder.set_sampling_factor(SamplingFactor::R_4_4_4);
    encoder
        .encode(
            image.rgba(),
            side(image.width())?,
            side(image.height())?,
            ColorType::Rgba,
        )
        .map_err(|error| EncodeError(error.to_string()))?;
    Ok(out)
}

fn webp(image: &Image) -> Result<Vec<u8>, EncodeError> {
    let mut out = Vec::new();
    image_webp::WebPEncoder::new(&mut out)
        .encode(
            image.rgba(),
            image.width(),
            image.height(),
            image_webp::ColorType::Rgba8,
        )
        .map_err(|error| EncodeError(error.to_string()))?;
    Ok(out)
}

/// Encodes a frame.
///
/// # Errors
///
/// When the encoder refuses the frame; for JPEG, a side over 65535 pixels.
pub fn encode(image: &Image, encoding: Encoding) -> Result<Vec<u8>, EncodeError> {
    match encoding {
        Encoding::Jpeg { quality } => jpeg(image, quality),
        Encoding::WebpLossless => webp(image),
    }
}
