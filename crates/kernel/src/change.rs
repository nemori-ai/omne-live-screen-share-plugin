//! Whether two frames differ, and where: an exact comparison at full size, reported by cells of a grid.

use crate::image::Image;

/// The grid a frame is cut into to say where it changed.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Grid {
    /// Cells across; at least one.
    pub cols: u16,
    /// Cells down; at least one.
    pub rows: u16,
}

impl Default for Grid {
    /// Thirty-two by twenty: a cell of a 1280 by 800 window is 40 pixels square, about two lines of text.
    fn default() -> Self {
        Self { cols: 32, rows: 20 }
    }
}

/// A rectangle of cells, both ends included.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct CellRect {
    /// The leftmost column.
    pub left: u16,
    /// The topmost row.
    pub top: u16,
    /// The rightmost column.
    pub right: u16,
    /// The lowest row.
    pub bottom: u16,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Cell {
    Same,
    Changed,
}

/// Which cells of the grid differ between two frames.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Change {
    grid: Grid,
    cells: Vec<bool>,
}

impl Change {
    fn filled(grid: Grid, cell: Cell) -> Self {
        let changed = cell == Cell::Changed;
        Self {
            grid,
            cells: vec![changed; usize::from(grid.cols) * usize::from(grid.rows)],
        }
    }

    /// How many cells differ.
    #[must_use]
    pub fn count(&self) -> usize {
        self.cells.iter().filter(|&&changed| changed).count()
    }

    /// Whether no cell differs: the two frames are the same, pixel for pixel.
    #[must_use]
    pub fn is_none(&self) -> bool {
        !self.cells.contains(&true)
    }

    /// The cells that differ, in thousandths of the grid, rounded up: one cell of many is never zero.
    #[must_use]
    pub fn per_mille(&self) -> u32 {
        let total = self.cells.len().max(1);
        u32::try_from((self.count() * 1000).div_ceil(total)).unwrap_or(1000)
    }

    /// Whether the cell at a column and a row differs.
    #[must_use]
    pub fn at(&self, col: u16, row: u16) -> bool {
        col < self.grid.cols
            && row < self.grid.rows
            && self.cells[usize::from(row) * usize::from(self.grid.cols) + usize::from(col)]
    }

    /// The smallest rectangle of cells that holds every cell that differs; none when the frames are the same.
    #[must_use]
    pub fn bounds(&self) -> Option<CellRect> {
        let mut bounds: Option<CellRect> = None;
        for row in 0..self.grid.rows {
            for col in 0..self.grid.cols {
                if !self.at(col, row) {
                    continue;
                }
                let held = bounds.get_or_insert(CellRect {
                    left: col,
                    top: row,
                    right: col,
                    bottom: row,
                });
                held.left = held.left.min(col);
                held.right = held.right.max(col);
                held.top = held.top.min(row);
                held.bottom = held.bottom.max(row);
            }
        }
        bounds
    }

    /// The grid the cells are of.
    #[must_use]
    pub fn grid(&self) -> Grid {
        self.grid
    }
}

/// Where the cells of one side start: `count + 1` offsets from 0 to `length`.
fn edges(length: u32, count: u16) -> Vec<usize> {
    let (length, count) = (u64::from(length), u64::from(count));
    (0..=count)
        .map(|edge| {
            usize::try_from(edge * length / count).expect("an offset inside a frame fits usize")
        })
        .collect()
}

/// Compares two frames exactly and answers which cells of the grid differ.
///
/// Every byte is compared: one pixel that changed marks its cell. Frames of different sizes differ in every cell.
/// A grid with a side of zero is taken as one cell on that side.
#[must_use]
pub fn diff(before: &Image, after: &Image, grid: Grid) -> Change {
    let grid = Grid {
        cols: grid.cols.max(1),
        rows: grid.rows.max(1),
    };
    if before.width() != after.width() || before.height() != after.height() {
        return Change::filled(grid, Cell::Changed);
    }
    let mut change = Change::filled(grid, Cell::Same);
    let columns = edges(before.width(), grid.cols);
    let rows = edges(before.height(), grid.rows);
    let cols = usize::from(grid.cols);
    for (row, band) in rows.windows(2).enumerate() {
        for y in band[0]..band[1] {
            let (old, new) = (before.row_at(y), after.row_at(y));
            if old == new {
                continue;
            }
            for (col, span) in columns.windows(2).enumerate() {
                let bytes = span[0] * 4..span[1] * 4;
                if old[bytes.clone()] != new[bytes] {
                    change.cells[row * cols + col] = true;
                }
            }
        }
    }
    change
}
