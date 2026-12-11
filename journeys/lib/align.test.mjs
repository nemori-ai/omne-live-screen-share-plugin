import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alignment, coverage, driftPerMinute, lag, median, readiness, share } from './align.mjs'

/** Entries whose screen is always this many milliseconds behind the middle of the words. */
const behindBy = (lag, count = 10, every = 20_000) =>
  Array.from({ length: count }, (_, at) => {
    const from = at * every
    const to = from + 2_000
    return { from, to, onScreen: (from + to) / 2 - lag, takenAt: to + 120 }
  })

test('the middle of some numbers, odd and even', () => {
  assert.equal(median([3, 1, 2]), 2)
  assert.equal(median([4, 1, 3, 2]), 2.5)
  assert.ok(Number.isNaN(median([])))
  // The nearest rank of ten numbers at nine tenths is the ninth of them, not the tenth.
  assert.equal(share([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.9), 9)
  assert.equal(share([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 1), 10)
  assert.equal(share([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0), 1)
  assert.equal(share([5], 0.9), 5)
})

test('a screen always behind by the same amount has that error and no drift', () => {
  const found = alignment(behindBy(180))
  assert.equal(found.entries, 10)
  assert.equal(found.median, 180)
  assert.equal(found.ninety, 180)
  assert.equal(found.driftPerMinute, 0)
  assert.ok(found.spanMinutes > 2, `${found.spanMinutes} minutes`)
})

test('moving every screen one second later moves the error one second', () => {
  const still = alignment(behindBy(180))
  const moved = alignment(behindBy(180).map(one => ({ ...one, onScreen: one.onScreen - 1_000 })))
  assert.equal(moved.median - still.median, 1_000)
})

test('a screen that falls further behind shows as drift', () => {
  const entries = behindBy(0).map((one, at) => ({ ...one, onScreen: one.onScreen - at * 50 }))
  const found = alignment(entries)
  // Twenty seconds between entries, fifty milliseconds more lag each time: a hundred and fifty a minute.
  assert.ok(Math.abs(found.driftPerMinute - 150) < 1, `${found.driftPerMinute}`)
  assert.equal(alignment(behindBy(0)).driftPerMinute, 0, 'a steady screen does not drift')
})

test('drift of one point, or of points all at one moment, is none', () => {
  assert.equal(driftPerMinute([{ at: 5, error: 9 }]), 0)
  assert.equal(driftPerMinute([{ at: 5, error: 9 }, { at: 5, error: -9 }]), 0)
})

test('an entry whose numbers are missing is left out, not counted as zero', () => {
  const found = alignment([...behindBy(180, 3), { from: 0, to: 1 }, { onScreen: 5 }, {}])
  assert.equal(found.entries, 3)
  assert.equal(found.median, 180)
})

test('how long an entry took after the words ended, and how many were over a limit', () => {
  const entries = behindBy(0, 5).map((one, at) => ({ ...one, takenAt: one.to + at * 200 }))
  const found = readiness(entries)
  assert.equal(found.entries, 5)
  assert.equal(found.median, 400)
  assert.equal(found.worst, 800)
  assert.equal(found.over(500), 2, 'the ones at 600 and 800')
  assert.equal(found.over(1_000), 0)
})

const shown = (screen, since, keptAt) => ({ screen, since, keptAt })

test('an entry whose screens span its words leaves no gap', () => {
  const screens = [shown(1, 0, 10), shown(2, 1000, 1100)]
  const { whole, worst } = coverage([{ from: 500, to: 1500, screens: [1, 2] }], screens)
  assert.equal(whole, 1)
  assert.equal(worst, 0)
})

test('the part of the words after the last screen it carries is the gap', () => {
  const screens = [shown(1, 0, 10), shown(2, 1000, 1100)]
  const { whole, worst } = coverage([{ from: 500, to: 1500, screens: [1] }], screens)
  assert.equal(whole, 0)
  assert.equal(worst, 500)
})

test('an entry carrying no screen at all is a gap of the whole sentence', () => {
  const { worst, over } = coverage([{ from: 0, to: 2000, screens: [] }], [shown(1, 0, 10)])
  assert.equal(worst, 2000)
  assert.equal(over(500), 1)
})

test('the lag of a screen is from its own moment to the taking of its picture', () => {
  const { median: half, worst, screens } = lag([shown(1, 0, 100), shown(2, 1000, 1400), shown(3, 2000, 2200)])
  assert.equal(screens, 3)
  assert.equal(half, 200)
  assert.equal(worst, 400)
})

test('a lag that grows through the call shows as drift', () => {
  const { driftPerMinute } = lag([shown(1, 0, 0), shown(2, 60_000, 60_100), shown(3, 120_000, 120_200)])
  assert.ok(Math.abs(driftPerMinute - 100) < 1, String(driftPerMinute))
})
