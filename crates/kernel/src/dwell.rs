//! Where the pointer rested: samples of its place in, the stretches it stayed in one spot out.

use crate::units::{Ms, Place, Span, WHOLE};

/// One reading of the pointer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Sample {
    /// When it was read.
    pub at: Ms,
    /// Where it was in the window; none when it was outside the window or over a window in front of it.
    pub place: Option<Place>,
}

/// One stretch the pointer stayed in one spot.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Dwell {
    /// From its first reading there to its last.
    pub span: Span,
    /// The mean of its readings there.
    pub place: Place,
}

/// What counts as resting.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Resting {
    /// How far a reading may be from the first of its run, in ten-thousandths of the longer side of the window.
    pub radius: u16,
    /// How long a run lasts before it counts, in milliseconds.
    pub min_ms: u64,
}

#[derive(Debug, Clone, Copy)]
struct Run {
    from: Ms,
    to: Ms,
    anchor: Place,
    sum: (u64, u64),
    readings: u64,
}

impl Run {
    fn start(at: Ms, place: Place) -> Self {
        Self {
            from: at,
            to: at,
            anchor: place,
            sum: (u64::from(place.x), u64::from(place.y)),
            readings: 1,
        }
    }

    fn dwell(&self, min_ms: u64) -> Option<Dwell> {
        let mean = |sum: u64| {
            u16::try_from((sum + self.readings / 2) / self.readings)
                .expect("a mean of places is a place")
        };
        (self.to.since(self.from) >= min_ms).then(|| Dwell {
            span: Span {
                from: self.from,
                to: self.to,
            },
            place: Place::new(mean(self.sum.0), mean(self.sum.1)),
        })
    }
}

/// The pointer of one stream, followed reading by reading.
#[derive(Debug, Clone)]
pub struct Dwells {
    resting: Resting,
    shape: (u32, u32),
    open: Option<Run>,
    last_place: Option<Place>,
    rested: Vec<Dwell>,
}

impl Dwells {
    /// A pointer with no reading yet, in a window taken as square until [`Dwells::shaped`] says otherwise.
    #[must_use]
    pub fn new(resting: Resting) -> Self {
        Self {
            resting,
            shape: (1, 1),
            open: None,
            last_place: None,
            rested: Vec::new(),
        }
    }

    /// Tells the size of the window in pixels, so that a distance is the same across and down.
    pub fn shaped(&mut self, width: u32, height: u32) {
        self.shape = (width.max(1), height.max(1));
    }

    /// Whether a place is within the resting radius of another, measured in pixels of the window.
    fn near(&self, a: Place, b: Place) -> bool {
        let (width, height) = (u64::from(self.shape.0), u64::from(self.shape.1));
        let dx = u64::from(a.x.abs_diff(b.x)) * width;
        let dy = u64::from(a.y.abs_diff(b.y)) * height;
        let reach = u64::from(self.resting.radius) * width.max(height);
        dx * dx + dy * dy <= reach * reach
    }

    fn close(&mut self) {
        if let Some(dwell) = self
            .open
            .take()
            .and_then(|run| run.dwell(self.resting.min_ms))
        {
            self.rested.push(dwell);
        }
    }

    /// Takes one reading. Readings come in the order of their times.
    pub fn push(&mut self, sample: Sample) {
        self.last_place = sample.place;
        let Some(place) = sample.place else {
            self.close();
            return;
        };
        let near = self.open.is_some_and(|run| self.near(run.anchor, place));
        match &mut self.open {
            Some(run) if near => {
                run.to = sample.at;
                run.sum = (
                    run.sum.0 + u64::from(place.x),
                    run.sum.1 + u64::from(place.y),
                );
                run.readings += 1;
            }
            _ => {
                self.close();
                self.open = Some(Run::start(sample.at, place));
            }
        }
    }

    /// Splits any ongoing run at a major screen change `at` so rests belong to the screen shown underneath them.
    pub fn cut_at(&mut self, at: Ms) {
        self.close();
        if let Some(place) = self.last_place {
            self.open = Some(Run::start(at, place));
        }
    }

    /// The stretches the pointer rested that share a moment with a window of time, oldest first.
    ///
    /// The run still going counts as far as its last reading.
    #[must_use]
    pub fn within(&self, window: Span) -> Vec<Dwell> {
        let open = self
            .open
            .as_ref()
            .and_then(|run| run.dwell(self.resting.min_ms));
        self.rested
            .iter()
            .copied()
            .chain(open)
            .filter(|dwell| dwell.span.overlaps(window))
            .collect()
    }

    /// Forgets the stretches that ended before a time.
    pub fn forget_before(&mut self, at: Ms) {
        self.rested.retain(|dwell| dwell.span.to >= at);
    }
}

const _: () = assert!(WHOLE == 10_000, "a place is in ten-thousandths");
