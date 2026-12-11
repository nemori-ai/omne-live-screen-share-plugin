// Several windows watched at once: the collection holds one sub-state a lend, and an event finds its own.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NONE, stepping, telling, watched } from '../../plugin/client/watchers.js'

const lent = lend => ({ kind: 'lent', lend })
const settled = (lend, title) => ({ kind: 'settled', lend, answer: { kind: 'watching', app: 'App', title } })
const frame = (lend, answer) => ({ kind: 'frame', lend, answer })

/** Starts, takes two lends and settles both: two windows watched. */
function two() {
  let now = NONE
  const all = []
  for (const event of [{ kind: 'start' }, lent('a'), settled('a', 'One'), lent('b'), settled('b', 'Two')]) {
    const after = stepping(now, event)
    now = after.state
    all.push(...after.effects)
  }
  return { state: now, effects: all }
}

test('nothing is watched at the start', () => {
  assert.deepEqual(watched(NONE), [])
})

test('a second lend is added, not swapped for the first', () => {
  const { state } = two()
  assert.deepEqual(
    watched(state).map(one => ({ lend: one.lend, title: one.window.title })),
    [
      { lend: 'a', title: 'One' },
      { lend: 'b', title: 'Two' },
    ],
  )
})

test('an event carries the lend it is about, and only that one moves', () => {
  const { state } = two()
  const after = stepping(state, frame('a', { kind: 'paused', why: 'person' }))
  assert.equal(watched(after.state).find(one => one.lend === 'a')?.kind, 'paused')
  assert.equal(watched(after.state).find(one => one.lend === 'b')?.kind, 'watching')
})

test('an event about a lend that is not held changes nothing', () => {
  const { state } = two()
  const after = stepping(state, frame('zzz', { kind: 'ended' }))
  assert.deepEqual(after.effects, [])
  assert.deepEqual(watched(after.state).map(one => one.lend), ['a', 'b'])
})

test('stopping one releases that one and leaves the other watched', () => {
  const { state } = two()
  const after = stepping(state, { kind: 'stop', lend: 'a' })
  assert.deepEqual(after.effects, [{ kind: 'release', lend: 'a' }])
  assert.deepEqual(watched(after.state).map(one => one.lend), ['b'])
})

test('stopping with no lend named releases every one of them', () => {
  const { state } = two()
  const after = stepping(state, { kind: 'stop' })
  assert.deepEqual(after.effects, [{ kind: 'release', lend: 'a' }, { kind: 'release', lend: 'b' }])
  assert.deepEqual(watched(after.state), [])
})

test('a window that ends leaves the collection, and the other goes on', () => {
  const { state } = two()
  const after = stepping(state, frame('b', { kind: 'ended', why: 'window-closed' }))
  assert.deepEqual(watched(after.state).map(one => one.lend), ['a'])
  assert.ok(after.effects.some(one => one.kind === 'closed' && one.lend === 'b'))
})

test('a tick asks a frame of each one that has none in flight, and of no other', () => {
  // Settling already asked for one frame of each, so a tick while those are in flight asks for nothing.
  const { state } = two()
  assert.deepEqual(stepping(state, { kind: 'tick' }).effects, [])
  // One of them answers; only that one is asked again.
  const answered = stepping(state, frame('a', { kind: 'frame', takenAt: 1 })).state
  assert.deepEqual(stepping(answered, { kind: 'tick' }).effects, [{ kind: 'take', lend: 'a' }])
})

test('what the person is told names the windows while all is well, and says nothing of none', () => {
  assert.equal(telling(NONE), '')
  const { state } = two()
  assert.equal(telling(state), '')
  const after = stepping(state, frame('a', { kind: 'paused', why: '你暂停了' }))
  assert.match(telling(after.state), /One/u)
})
