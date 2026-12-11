// What the page tells the device it is waiting for, against what the server says the agent asked for.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NONE, after, difference, over, owed, waiting } from '../../plugin/client/waits.js'

const asked = (...pairs) => pairs.map(([id, stillSeconds]) => ({ id, stillSeconds }))
/** What the page holds after telling the device everything of this list. */
const telling = (told, list) => after(told, difference(told, list), list)

test('with nothing told yet, everything asked for is to be told', () => {
  assert.deepEqual(difference(NONE, asked([1, 20], [2, 5])), { set: asked([1, 20], [2, 5]), stop: [] })
})

test('what the device already holds is not told again', () => {
  const told = telling(NONE, asked([1, 20], [2, 5]))
  assert.deepEqual(difference(told, asked([1, 20], [2, 5])), { set: [], stop: [] })
})

test('one the agent stopped waiting for is taken back from the device', () => {
  const told = telling(NONE, asked([1, 20], [2, 5]))
  assert.deepEqual(difference(told, asked([1, 20])), { set: [], stop: [2] })
})

test('one added beside the others is the only one told', () => {
  const told = telling(NONE, asked([1, 20]))
  assert.deepEqual(difference(told, asked([1, 20], [3, 60])), { set: asked([3, 60]), stop: [] })
})

test('a length that changed under the same number is told again, so the newer one counts', () => {
  const told = telling(NONE, asked([1, 20]))
  assert.deepEqual(difference(told, asked([1, 45])), { set: asked([1, 45]), stop: [] })
})

test('a call waiting for nothing takes back everything', () => {
  const told = telling(NONE, asked([1, 20], [2, 5]))
  assert.deepEqual(difference(told, []), { set: [], stop: [1, 2] })
})

test('one that is over is never told again, however long the server goes on listing it', () => {
  // The hit and the server's record cross. Telling the device again would make it happen a second time, and
  // every happening wakes the agent.
  const told = over(telling(NONE, asked([1, 20])), 1)
  assert.equal(waiting(told, 1), false)
  assert.deepEqual(difference(told, asked([1, 20])), { set: [], stop: [] })
  assert.deepEqual(difference(told, asked([1, 45])), { set: [], stop: [] }, 'not even under a new length')
})

test('one that is over is not taken back either: the device has dropped it already', () => {
  const told = over(telling(NONE, asked([1, 20])), 1)
  assert.deepEqual(difference(told, []), { set: [], stop: [] })
})

test('one that is over and no longer listed is forgotten, so nothing grows for ever', () => {
  const told = after(over(telling(NONE, asked([1, 20], [2, 5])), 1), { set: [], stop: [] }, asked([2, 5]))
  assert.deepEqual([...told.keys()], [2])
})

test('one that is over and still listed is kept, or it would be told again', () => {
  const told = after(over(telling(NONE, asked([1, 20])), 1), { set: [], stop: [] }, asked([1, 20]))
  assert.deepEqual([...told.keys()], [1])
})

test('what was told is not changed by working out the difference', () => {
  const told = telling(NONE, asked([1, 20]))
  difference(told, asked([2, 5]))
  assert.deepEqual([...told.keys()], [1])
})

test('what is owed when the device answers: told now, told later, or nothing', () => {
  assert.equal(owed({ kind: 'watch-hit', watch: 1, stream: 1, screen: 3, at: 9000 }), 'now')
  assert.equal(owed({ kind: 'watch-gone', watch: 1, why: 'ended' }), 'later')
  assert.equal(owed({ kind: 'watch-gone', watch: 1, why: 'taken' }), 'nothing')
  assert.equal(owed({ kind: 'watch-gone', watch: 1, why: 'replaced' }), 'nothing')
  assert.equal(owed({ kind: 'watch-gone', watch: 1, why: 'something new' }), 'nothing')
})
