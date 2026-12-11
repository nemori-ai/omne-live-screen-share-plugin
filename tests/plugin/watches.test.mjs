import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LEAST_SECONDS, MOST_SECONDS, watchSet, watchStop, watchesOf } from '../../plugin/server/watches.js'
import { CALL, OTHER, storage } from './store.mjs'

test('a call nobody waited in waits for nothing', async () => {
  assert.deepEqual(await watchesOf(storage(), CALL), [])
})

test('waiting for a window gives a number of this call and keeps it', async () => {
  const store = storage()
  const first = await watchSet(store, { call: CALL, stillSeconds: 20 })
  assert.deepEqual(first, { set: true, id: 1, watching: [{ id: 1, stillSeconds: 20, state: 'waiting' }] })
  const second = await watchSet(store, { call: CALL, stillSeconds: 5 })
  assert.equal(second.id, 2)
  assert.deepEqual(await watchesOf(store, CALL), [
    { id: 1, stillSeconds: 20, state: 'waiting' },
    { id: 2, stillSeconds: 5, state: 'waiting' },
  ])
})

test('numbers are not used twice even after the one before was stopped', async () => {
  const store = storage()
  await watchSet(store, { call: CALL, stillSeconds: 20 })
  await watchStop(store, { call: CALL, id: 1 })
  const again = await watchSet(store, { call: CALL, stillSeconds: 20 })
  assert.equal(again.id, 2, 'a number of a watch that is over is not handed out again')
})

test('a number is never handed out while another watch still holds it', async () => {
  const store = storage()
  for (const stillSeconds of [10, 20, 30]) await watchSet(store, { call: CALL, stillSeconds })
  await watchStop(store, { call: CALL, id: 1 })
  await watchStop(store, { call: CALL, id: 2 })
  const again = await watchSet(store, { call: CALL, stillSeconds: 40 })
  assert.equal(again.id, 4, 'the number 3 is still watching: handing it out again would replace it')
  const once_more = await watchSet(store, { call: CALL, stillSeconds: 50 })
  assert.equal(once_more.id, 5)
  assert.deepEqual(
    (await watchesOf(store, CALL)).map(one => one.id),
    [3, 4, 5],
    'every number watching is its own',
  )
})

test('one call does not wait for what another is waiting for', async () => {
  const store = storage()
  await watchSet(store, { call: CALL, stillSeconds: 20 })
  assert.deepEqual(await watchesOf(store, OTHER), [])
})

test('a length nothing could mean is refused, not rounded', async () => {
  const store = storage()
  for (const stillSeconds of [0, LEAST_SECONDS - 0.5, MOST_SECONDS + 1, Number.NaN, Infinity, '20', null]) {
    const answer = await watchSet(store, { call: CALL, stillSeconds })
    assert.equal(answer.set, false, `${String(stillSeconds)} should be refused`)
    assert.match(answer.why, /^invalid: hold still for/u)
  }
  assert.deepEqual(await watchesOf(store, CALL), [], 'nothing refused was kept')
})

test('the shortest and the longest worth waiting for are taken', async () => {
  const store = storage()
  assert.equal((await watchSet(store, { call: CALL, stillSeconds: LEAST_SECONDS })).set, true)
  assert.equal((await watchSet(store, { call: CALL, stillSeconds: MOST_SECONDS })).set, true)
})

test('a number that is no call waits for nothing and is said so', async () => {
  const store = storage()
  const answer = await watchSet(store, { call: 'not-a-call', stillSeconds: 20 })
  assert.deepEqual(answer, { set: false, why: 'invalid: call is the number of this call' })
  assert.deepEqual(await watchesOf(store, 'not-a-call'), [])
})

test('stopping one leaves the others and says it stopped', async () => {
  const store = storage()
  await watchSet(store, { call: CALL, stillSeconds: 20 })
  await watchSet(store, { call: CALL, stillSeconds: 5 })
  const answer = await watchStop(store, { call: CALL, id: 1 })
  assert.equal(answer.stopped, true)
  assert.deepEqual(await watchesOf(store, CALL), [{ id: 2, stillSeconds: 5, state: 'waiting' }])
})

test('stopping what was never waited for says so rather than pretending', async () => {
  const store = storage()
  await watchSet(store, { call: CALL, stillSeconds: 20 })
  assert.deepEqual(await watchStop(store, { call: CALL, id: 9 }), { stopped: false, why: 'not waiting for that' })
  assert.deepEqual(await watchStop(store, { call: CALL, id: 1 }), { stopped: true, watching: [] })
  assert.deepEqual(await watchStop(store, { call: CALL, id: 1 }), { stopped: false, why: 'not waiting for that' })
})
