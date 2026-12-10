//! Whether two frames differ and where (A2): the comparison is exact, at full size.

#![expect(
    clippy::unwrap_used,
    reason = "a helper of a test fails the test by panicking"
)]

use screen_kernel::{
    change::{self, CellRect, Grid},
    image::Image,
};

const GRID: Grid = Grid { cols: 32, rows: 20 };

fn grey(width: u32, height: u32, value: u8) -> Vec<u8> {
    [value, value, value, 255].repeat(usize::try_from(width * height).unwrap())
}

fn frame(width: u32, height: u32, rgba: Vec<u8>) -> Image {
    Image::from_rgba(width, height, rgba).unwrap()
}

/// A frame of one grey with one channel of one pixel moved by one.
fn one_pixel_off(width: u32, height: u32, x: u32, y: u32, channel: usize) -> Image {
    let mut rgba = grey(width, height, 100);
    rgba[usize::try_from((y * width + x) * 4).unwrap() + channel] = 101;
    frame(width, height, rgba)
}

#[test]
fn the_same_frame_differs_in_no_cell() {
    let a = frame(640, 400, grey(640, 400, 100));
    let same = change::diff(&a, &a.clone(), GRID);
    assert!(same.is_none(), "{} cells differ", same.count());
    assert_eq!(
        (same.count(), same.per_mille(), same.bounds()),
        (0, 0, None)
    );
}

#[test]
fn one_pixel_that_changed_by_one_marks_exactly_its_cell() {
    let base = frame(640, 400, grey(640, 400, 100));
    // 640 by 400 over 32 by 20: a cell is 20 pixels square.
    let places = [
        (0, 0, 0, 0),
        (19, 19, 0, 0),
        (20, 0, 1, 0),
        (639, 399, 31, 19),
        (321, 205, 16, 10),
    ];
    for (x, y, col, row) in places {
        for channel in 0..4 {
            let change = change::diff(&base, &one_pixel_off(640, 400, x, y, channel), GRID);
            assert_eq!(change.count(), 1, "pixel {x},{y} channel {channel}");
            assert!(change.at(col, row), "pixel {x},{y} is in cell {col},{row}");
            assert_eq!(
                change.per_mille(),
                2,
                "one cell of 640 is rounded up, never to zero"
            );
            assert_eq!(
                change.bounds(),
                Some(CellRect {
                    left: col,
                    top: row,
                    right: col,
                    bottom: row
                })
            );
        }
    }
}

#[test]
fn every_pixel_of_a_small_frame_is_seen_when_it_alone_changes() {
    // A size the grid does not divide: every pixel still belongs to exactly one cell.
    let (width, height) = (67, 41);
    let base = frame(width, height, grey(width, height, 100));
    let mut seen = 0;
    for y in 0..height {
        for x in 0..width {
            let change = change::diff(&base, &one_pixel_off(width, height, x, y, 1), GRID);
            assert_eq!(change.count(), 1, "pixel {x},{y}");
            seen += 1;
        }
    }
    assert_eq!(seen, 67 * 41);
}

#[test]
fn no_cell_outside_the_grid_differs() {
    let grid = Grid { cols: 4, rows: 3 };
    let change = change::diff(
        &frame(8, 6, grey(8, 6, 10)),
        &frame(8, 6, grey(8, 6, 200)),
        grid,
    );
    assert_eq!(change.count(), 12, "every cell differs");
    for (col, row) in [(4, 0), (0, 3), (4, 3), (u16::MAX, u16::MAX), (3, 3), (4, 2)] {
        assert!(
            !change.at(col, row),
            "the cell at {col},{row} is outside the grid of 4 by 3"
        );
    }
    assert!(change.at(3, 2), "the last cell inside it does differ");
}

#[test]
fn the_cells_that_differ_are_counted_and_bounded() {
    let base = frame(640, 400, grey(640, 400, 100));
    let mut rgba = grey(640, 400, 100);
    // A block from pixel 100,60 to 299,159: columns 5 to 14, rows 3 to 7.
    for y in 60..160_u32 {
        for x in 100..300_u32 {
            rgba[usize::try_from((y * 640 + x) * 4).unwrap()] = 0;
        }
    }
    let change = change::diff(&base, &frame(640, 400, rgba), GRID);
    assert_eq!(change.count(), 10 * 5);
    assert_eq!(
        change.bounds(),
        Some(CellRect {
            left: 5,
            top: 3,
            right: 14,
            bottom: 7
        })
    );
    assert_eq!(change.per_mille(), 79, "50 of 640 cells, rounded up");
    assert!(change.at(5, 3) && change.at(14, 7) && !change.at(4, 3) && !change.at(15, 7));
    assert!(
        !change.at(32, 0) && !change.at(0, 20),
        "a cell outside the grid does not differ"
    );
}

#[test]
fn frames_of_different_sizes_differ_everywhere() {
    let a = frame(640, 400, grey(640, 400, 100));
    let b = frame(640, 401, grey(640, 401, 100));
    let change = change::diff(&a, &b, GRID);
    assert_eq!((change.count(), change.per_mille()), (640, 1000));
    assert_eq!(
        change.bounds(),
        Some(CellRect {
            left: 0,
            top: 0,
            right: 31,
            bottom: 19
        })
    );
}

#[test]
fn a_grid_with_no_cells_on_a_side_is_one_cell_there() {
    let a = frame(8, 8, grey(8, 8, 100));
    let change = change::diff(&a, &one_pixel_off(8, 8, 3, 3, 0), Grid { cols: 0, rows: 0 });
    assert_eq!(
        (change.grid(), change.count()),
        (Grid { cols: 1, rows: 1 }, 1)
    );
    assert_eq!(Grid::default(), GRID);
}
