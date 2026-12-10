//! A frame as the kernel sees it: RGBA bytes with a size.

use std::{error::Error, fmt, io::Cursor};

/// The longest side of a frame the kernel takes, in pixels.
///
/// A window on an 8K screen is 7680 wide; twice that leaves room, and keeps every product of two sides inside `u32`.
pub const MAX_SIDE: u32 = 16_384;

const CHANNELS: usize = 4;

/// One frame: `width * height` pixels, four bytes each, rows top to bottom.
#[derive(Clone, PartialEq, Eq, Hash)]
pub struct Image {
    width: u32,
    height: u32,
    rgba: Vec<u8>,
}

impl fmt::Debug for Image {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "Image({}x{})", self.width, self.height)
    }
}

/// Why bytes are not a frame.
#[derive(Debug, Clone, PartialEq, Eq)]
#[non_exhaustive]
pub enum ImageError {
    /// A side is zero.
    Empty,
    /// A side is longer than [`MAX_SIDE`].
    TooLarge {
        /// The width given.
        width: u32,
        /// The height given.
        height: u32,
    },
    /// The byte count is not `width * height * 4`.
    Length {
        /// The count the size asks for.
        expected: usize,
        /// The count given.
        got: usize,
    },
    /// The bytes are not a PNG the decoder reads.
    Png(String),
}

impl fmt::Display for ImageError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Empty => write!(f, "a side of the frame is zero"),
            Self::TooLarge { width, height } => {
                write!(f, "frame of {width}x{height} is over {MAX_SIDE} on a side")
            }
            Self::Length { expected, got } => {
                write!(
                    f,
                    "frame has {got} bytes where its size asks for {expected}"
                )
            }
            Self::Png(reason) => write!(f, "frame is no readable png: {reason}"),
        }
    }
}

impl Error for ImageError {}

/// A side or an index as `usize`: every target this crate builds for holds a `u32` in it.
pub(crate) fn index(value: u32) -> usize {
    usize::try_from(value).expect("usize holds a u32 on every supported target")
}

impl Image {
    /// Takes RGBA bytes as a frame.
    ///
    /// # Errors
    ///
    /// When a side is zero or over [`MAX_SIDE`], or the byte count does not match the size.
    pub fn from_rgba(width: u32, height: u32, rgba: Vec<u8>) -> Result<Self, ImageError> {
        if width == 0 || height == 0 {
            return Err(ImageError::Empty);
        }
        if width > MAX_SIDE || height > MAX_SIDE {
            return Err(ImageError::TooLarge { width, height });
        }
        let expected = index(width) * index(height) * CHANNELS;
        if rgba.len() != expected {
            return Err(ImageError::Length {
                expected,
                got: rgba.len(),
            });
        }
        Ok(Self {
            width,
            height,
            rgba,
        })
    }

    /// Decodes a PNG into a frame: palettes, grey and 16-bit samples all become 8-bit RGBA.
    ///
    /// # Errors
    ///
    /// When the bytes are no PNG the decoder reads, or its size is no frame's.
    pub fn from_png(bytes: &[u8]) -> Result<Self, ImageError> {
        let png_error = |error: png::DecodingError| ImageError::Png(error.to_string());
        let mut decoder = png::Decoder::new(Cursor::new(bytes));
        decoder.set_transformations(png::Transformations::normalize_to_color8());
        let mut reader = decoder.read_info().map_err(png_error)?;
        let size = reader
            .output_buffer_size()
            .ok_or_else(|| ImageError::Png("its size does not fit in memory".to_owned()))?;
        let mut samples = vec![0; size];
        let frame = reader.next_frame(&mut samples).map_err(png_error)?;
        samples.truncate(frame.buffer_size());
        let rgba = match frame.color_type {
            png::ColorType::Rgba => samples,
            png::ColorType::Rgb => samples
                .chunks_exact(3)
                .flat_map(|rgb| [rgb[0], rgb[1], rgb[2], u8::MAX])
                .collect(),
            png::ColorType::Grayscale => samples
                .iter()
                .flat_map(|&grey| [grey, grey, grey, u8::MAX])
                .collect(),
            png::ColorType::GrayscaleAlpha => samples
                .chunks_exact(2)
                .flat_map(|pair| [pair[0], pair[0], pair[0], pair[1]])
                .collect(),
            png::ColorType::Indexed => {
                return Err(ImageError::Png("its palette was not expanded".to_owned()));
            }
        };
        Self::from_rgba(frame.width, frame.height, rgba)
    }

    /// A frame from bytes this crate made for that size.
    pub(crate) fn sized(width: u32, height: u32, rgba: Vec<u8>) -> Self {
        debug_assert_eq!(
            rgba.len(),
            index(width) * index(height) * CHANNELS,
            "{width}x{height}"
        );
        Self {
            width,
            height,
            rgba,
        }
    }

    /// The width in pixels.
    pub fn width(&self) -> u32 {
        self.width
    }

    /// The height in pixels.
    pub fn height(&self) -> u32 {
        self.height
    }

    /// The pixels, four bytes each, rows top to bottom.
    pub fn rgba(&self) -> &[u8] {
        &self.rgba
    }

    /// The bytes of one row.
    pub(crate) fn row(&self, y: u32) -> &[u8] {
        self.row_at(index(y))
    }

    /// The bytes of one row, by its index.
    pub(crate) fn row_at(&self, y: usize) -> &[u8] {
        let stride = index(self.width) * CHANNELS;
        &self.rgba[y * stride..(y + 1) * stride]
    }

    /// Paints one pixel; a place outside the frame is left alone.
    pub(crate) fn paint(&mut self, x: i64, y: i64, colour: [u8; 3]) {
        let (Ok(x), Ok(y)) = (u32::try_from(x), u32::try_from(y)) else {
            return;
        };
        if x >= self.width || y >= self.height {
            return;
        }
        let at = (index(y) * index(self.width) + index(x)) * CHANNELS;
        self.rgba[at..at + 3].copy_from_slice(&colour);
        self.rgba[at + 3] = u8::MAX;
    }
}
