// The path a hand moves a pointer along: it bows a little, runs past the target, comes back and rests.
// Only sums, products and square roots, so the same seed gives the same path on any machine.

/** Whole numbers from a seed, each below 2^32. */
export function numbers(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = state
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return (mixed ^ (mixed >>> 14)) >>> 0
  }
}

export const STEP_MS = 50

const between = (next, low, high) => low + (next() % (high - low + 1))
/** How far along a move the hand is at a share of its time: slow, fast, slow. */
const eased = share => share * share * share * (10 - 15 * share + 6 * share * share)
const rounded = point => ({ x: Math.round(point.x), y: Math.round(point.y) })

function leg(from, to, ms, bow) {
  const steps = Math.max(1, Math.round(ms / STEP_MS))
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  const length = Math.sqrt(dx * dx + dy * dy) || 1
  const [nx, ny] = [-dy / length, dx / length]
  const points = []
  for (let step = 1; step <= steps; step += 1) {
    const share = step / steps
    const along = eased(share)
    const aside = 4 * share * (1 - share) * bow
    points.push(rounded({ x: from.x + dx * along + nx * aside, y: from.y + dy * along + ny * aside }))
  }
  return points
}

/**
 * The points of one move, one each STEP_MS, the first one STEP_MS after it starts.
 * `rest` is how long the pointer stays on the target once it is there, in milliseconds.
 */
export function path({ from, to, seed, rest }) {
  const next = numbers(seed)
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  const distance = Math.sqrt(dx * dx + dy * dy)
  const reach = Math.min(1100, Math.max(300, Math.round((250 + (distance * 3) / 4) / STEP_MS) * STEP_MS))
  const past = Math.min(40, Math.max(6, (distance * between(next, 6, 14)) / 100))
  const unit = distance === 0 ? { x: 1, y: 0 } : { x: dx / distance, y: dy / distance }
  const beyond = { x: to.x + unit.x * past, y: to.y + unit.y * past }
  const bow = ((between(next, 3, 8) * distance) / 100) * (next() % 2 === 0 ? 1 : -1)
  const out = leg(from, beyond, reach, bow)
  const back = leg(out.at(-1), to, between(next, 3, 5) * STEP_MS, 0)
  const resting = []
  for (let spent = STEP_MS; spent <= rest; spent += STEP_MS) {
    // A hand at rest is not still: it trembles by a pixel.
    resting.push({ x: to.x + between(next, -1, 1), y: to.y + between(next, -1, 1) })
  }
  return [...out, ...back, ...resting]
}
