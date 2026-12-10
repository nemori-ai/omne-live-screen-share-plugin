import assert from 'node:assert/strict'
import { test } from 'node:test'
import { STEP_MS, numbers, path } from './pointer.mjs'

/** Moves across a window of 1280 by 800, from seeds: each a start, a target and a seed of its own. */
function moves(count) {
  const next = numbers(20261210)
  return Array.from({ length: count }, () => ({
    from: { x: next() % 1280, y: next() % 800 },
    to: { x: 20 + (next() % 1240), y: 20 + (next() % 760) },
    seed: next(),
    rest: 400 + (next() % 20) * STEP_MS,
  }))
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

test('the same seed gives the same path, and another seed another', () => {
  const [move] = moves(1)
  assert.deepEqual(path(move), path(move))
  assert.notDeepEqual(path(move), path({ ...move, seed: move.seed + 1 }))
})

test('every move ends resting on its target, after running past it once', () => {
  const all = moves(500)
  const seen = new Set()
  let ranPast = 0
  for (const move of all) {
    const points = path(move)
    seen.add(JSON.stringify(move))
    const restSteps = move.rest / STEP_MS
    const resting = points.slice(-restSteps)
    assert.equal(resting.length, restSteps)
    for (const point of resting) assert.ok(distance(point, move.to) <= 2, 'the rest strays from the target')
    // Running past: before the rest, some point is farther from the start than the target is.
    const reach = distance(move.from, move.to)
    const before = points.slice(0, -restSteps)
    if (before.some(point => distance(point, move.from) > reach + 3)) ranPast += 1
    // No jump: the fastest step of a hand across this window stays under a fifth of it.
    let last = move.from
    for (const point of points) {
      assert.ok(distance(point, last) < 300, `a step of ${distance(point, last)} pixels`)
      last = point
    }
  }
  console.log(`moves: ${seen.size} distinct, ${ranPast} ran past their target`)
  assert.equal(seen.size, 500)
  assert.ok(ranPast > 450, `only ${ranPast} of 500 ran past`)
})

test('a path without the run past is told apart: the check above sees it', () => {
  // The negative control: a straight glide to the target never gets farther from the start than the target.
  const all = moves(500)
  let ranPast = 0
  for (const move of all) {
    const glide = Array.from({ length: 10 }, (_, step) => ({
      x: move.from.x + ((move.to.x - move.from.x) * (step + 1)) / 10,
      y: move.from.y + ((move.to.y - move.from.y) * (step + 1)) / 10,
    }))
    const reach = distance(move.from, move.to)
    if (glide.some(point => distance(point, move.from) > reach + 3)) ranPast += 1
  }
  assert.equal(ranPast, 0)
})
