//! Scaling a frame down by exact area averages, in whole numbers only.

use crate::image::{Image, index};

/// One output sample: the first input sample under it and how much of each it covers.
struct Span {
    first: usize,
    weights: Vec<u64>,
}

/// The spans that cut `from` samples into `to`: weights are in units of `1 / to` of a sample and sum to `from`.
fn spans(from: u32, to: u32) -> Vec<Span> {
    let (from, to) = (u64::from(from), u64::from(to));
    (0..to)
        .map(|out| {
            let (start, end) = (out * from, (out + 1) * from);
            let first = start / to;
            let last = (end - 1) / to;
            let weights = (first..=last)
                .map(|sample| end.min((sample + 1) * to) - start.max(sample * to))
                .collect();
            Span {
                first: usize::try_from(first).expect("a sample index fits usize"),
                weights,
            }
        })
        .collect()
}

/// Averages `stride`-spaced bytes of `line` under one span, rounding to nearest.
fn averaged(line: &[u8], stride: usize, offset: usize, span: &Span, total: u64) -> u8 {
    let sum: u64 = span
        .weights
        .iter()
        .enumerate()
        .map(|(step, weight)| weight * u64::from(line[(span.first + step) * stride + offset]))
        .sum();
    u8::try_from((sum + total / 2) / total).expect("a weighted mean of bytes is a byte")
}

/// The size a frame takes when its longer side becomes `long`, keeping its shape.
pub(crate) fn fitted(width: u32, height: u32, long: u32) -> (u32, u32) {
    let side = |short: u32, longer: u32| {
        let scaled =
            (u64::from(short) * u64::from(long) + u64::from(longer) / 2) / u64::from(longer);
        u32::try_from(scaled.max(1)).expect("a side scaled down is no longer than it was")
    };
    if width >= height {
        (long, side(height, width))
    } else {
        (side(width, height), long)
    }
}

/// Scales a frame so its longer side is at most `long` pixels; a frame that already fits is returned as it is.
///
/// Every output pixel is the exact area average of the input pixels under it, computed in whole numbers, so the
/// same frame gives the same bytes on every target.
pub fn fit_long_edge(image: &Image, long: u32) -> Image {
    let long = long.max(1);
    if image.width().max(image.height()) <= long {
        return image.clone();
    }
    let (width, height) = fitted(image.width(), image.height(), long);
    let across = spans(image.width(), width);
    let down = spans(image.height(), height);
    let narrow_stride = index(width) * 4;
    let mut narrow = Vec::with_capacity(narrow_stride * index(image.height()));
    for y in 0..image.height() {
        let row = image.row(y);
        for span in &across {
            for channel in 0..4 {
                narrow.push(averaged(row, 4, channel, span, u64::from(image.width())));
            }
        }
    }
    let mut out = Vec::with_capacity(narrow_stride * index(height));
    for span in &down {
        for at in 0..narrow_stride {
            out.push(averaged(
                &narrow,
                narrow_stride,
                at,
                span,
                u64::from(image.height()),
            ));
        }
    }
    Image::sized(width, height, out)
}
