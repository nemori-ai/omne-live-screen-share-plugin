// What a reading of a real call comes to: how far the screen an entry carried was from the words it went with,
// and whether that distance grows. Nothing here reads a clock or a file: it is given the record and returns numbers.

/** The middle value of some numbers; the mean of the two middle ones when there is an even count. */
export function median(numbers) {
  if (numbers.length === 0) return Number.NaN
  const sorted = [...numbers].sort((a, b) => a - b)
  const half = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2
}

/** The number at this share of the way through them, by nearest rank: a share of 1 is the largest. */
export function share(numbers, of) {
  if (numbers.length === 0) return Number.NaN
  const sorted = [...numbers].sort((a, b) => a - b)
  const at = Math.min(sorted.length - 1, Math.max(0, Math.round(of * (sorted.length - 1))))
  return sorted[at]
}

/**
 * The slope of a straight line through the points, in units of y per minute of x, where x is in milliseconds.
 * Returns 0 when every point shares one x: a single moment says nothing about drift.
 */
export function driftPerMinute(points) {
  if (points.length < 2) return 0
  const meanOf = pick => points.reduce((sum, one) => sum + pick(one), 0) / points.length
  const [mx, my] = [meanOf(one => one.at), meanOf(one => one.error)]
  let top = 0
  let bottom = 0
  for (const one of points) {
    top += (one.at - mx) * (one.error - my)
    bottom += (one.at - mx) ** 2
  }
  if (bottom === 0) return 0
  return (top / bottom) * 60_000
}

/**
 * How far each entry's screen was from the words it went with.
 *
 * An entry carries a screen, and the screen says how many seconds it had been open when it was taken (`onScreen`,
 * in milliseconds). The words it went with were said between `from` and `to` on the same clock. The error is
 * how much older the screen is than the middle of those words: positive means the screen is behind the words.
 */
export function alignment(entries) {
  const points = entries
    .filter(one => Number.isFinite(one.onScreen) && Number.isFinite(one.from) && Number.isFinite(one.to))
    .map(one => ({ at: (one.from + one.to) / 2, error: (one.from + one.to) / 2 - one.onScreen }))
  const errors = points.map(one => one.error)
  return {
    entries: points.length,
    median: median(errors),
    ninety: share(errors.map(Math.abs), 0.9),
    worst: errors.length === 0 ? Number.NaN : Math.max(...errors.map(Math.abs)),
    driftPerMinute: driftPerMinute(points),
    spanMinutes: points.length < 2 ? 0 : (Math.max(...points.map(p => p.at)) - Math.min(...points.map(p => p.at))) / 60_000,
  }
}

/**
 * How long each entry took to be taken in after the words it goes with ended.
 * `takenAt` and `to` are on one clock, in milliseconds.
 */
export function readiness(entries) {
  const waits = entries
    .filter(one => Number.isFinite(one.takenAt) && Number.isFinite(one.to))
    .map(one => one.takenAt - one.to)
  return {
    entries: waits.length,
    median: median(waits),
    ninety: share(waits, 0.9),
    worst: waits.length === 0 ? Number.NaN : Math.max(...waits),
    over: limit => waits.filter(one => one > limit).length,
  }
}
