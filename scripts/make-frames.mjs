// Writes the frames the check of the two builds runs on: screens of text-like rows, drawn from a fixed sequence.
// usage: node scripts/make-frames.mjs <out dir>
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { screen } from './lib/screens.mjs'

const [, , out] = process.argv
if (out === undefined) {
  console.error('usage: node scripts/make-frames.mjs <out dir>')
  process.exit(2)
}

mkdirSync(out, { recursive: true })
const frames = [
  ['light-2560x1600', 2560, 1600, 2184, false],
  ['dark-1728x1117', 1728, 1117, 7, true],
  ['tall-900x2000', 900, 2000, 42, false],
  ['small-640x400', 640, 400, 9, true],
  ['odd-1001x333', 1001, 333, 5, false],
]
for (const [name, width, height, seed, dark] of frames) writeFileSync(join(out, `${name}.png`), screen(width, height, seed, dark))
console.log(`wrote ${frames.length} frames to ${out}`)
