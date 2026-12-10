import assert from 'node:assert/strict'
import { test } from 'node:test'
import { flipped, kept, looked, validCall } from '../../plugin/server/timeline.js'

/** A storage port as the host lends it: every answer is `{ outcome: 'done', value }`, and it keeps what it is given. */
function storage() {
  const held = new Map()
  const done = value => ({ outcome: 'done', value })
  return {
    held,
    async get({ key }) {
      return done(held.has(key) ? { found: true, value: held.get(key) } : { found: false })
    },
    async put({ key, value }) {
      held.set(key, value)
      return done({})
    },
    async list({ prefix = '', after = '', limit = 100 }) {
      const keys = [...held.keys()].filter(key => key.startsWith(prefix) && key > after).sort()
      const page = keys.slice(0, limit)
      return done({
        entries: page.map(key => ({ key, kind: 'data', bytes: 0, updated: 0 })),
        next: keys.length > limit ? page.at(-1) : null,
      })
    },
  }
}

const CALL = '0123456789abcdef0123456789abcdef'
const OTHER = 'fedcba9876543210fedcba9876543210'
const ref = n => ({ storage: 'media', key: `k${n}`, mediaType: 'image/jpeg', bytes: '100', digest: `sha256:${n}` })
const screen = (number, since) => ({
  call: CALL,
  screen: number,
  stream: 1,
  since,
  keptAt: since + 700,
  line: `screen #${number}`,
  ref: ref(number),
})

test('a call is named by thirty-two hex digits and by nothing else', () => {
  assert.equal(validCall(CALL), true)
  for (const wrong of ['', 'abc', CALL.toUpperCase(), `${CALL}0`, CALL.slice(1), `${CALL.slice(0, 31)}g`, 7, null, undefined])
    assert.equal(validCall(wrong), false, String(wrong))
})

test('a screen kept is read back by its number, as it was kept', async () => {
  const port = storage()
  assert.deepEqual(await kept(port, screen(3, 5_000)), { kept: true })
  assert.deepEqual(await looked(port, { call: CALL, screen: 3 }), {
    found: true,
    screen: { screen: 3, stream: 1, since: 5_000, keptAt: 5_700, line: 'screen #3', ref: ref(3) },
  })
})

test('the same screen sent again is the same record, not a second one', async () => {
  const port = storage()
  await kept(port, screen(3, 5_000))
  await kept(port, screen(3, 5_000))
  assert.equal(port.held.size, 1)
  assert.equal((await flipped(port, { call: CALL })).screens.length, 1)
})

test('flipping answers the screens of the call in the order they were kept, and within a stretch of time', async () => {
  const port = storage()
  for (const [number, since] of [[2, 4_000], [10, 30_000], [1, 0], [3, 9_000]]) await kept(port, screen(number, since))
  const all = await flipped(port, { call: CALL })
  assert.deepEqual(all.screens.map(one => one.screen), [1, 2, 3, 10], 'ten comes after three, not after one')
  const some = await flipped(port, { call: CALL, from: 3_000, to: 10_000 })
  // Screen 1 was still what the window showed from 3 s to 4 s, so it is of this stretch too.
  assert.deepEqual(some.screens.map(one => one.screen), [1, 2, 3])
  assert.deepEqual((await flipped(port, { call: CALL, from: 4_000, to: 8_999 })).screens.map(one => one.screen), [2])
  assert.deepEqual((await flipped(port, { call: CALL, from: 40_000 })).screens.map(one => one.screen), [10])
  // A screen is in a stretch when it was showing during it: kept before, still the newest when it starts.
  const during = await flipped(port, { call: CALL, from: 5_000, to: 6_000 })
  assert.deepEqual(during.screens.map(one => one.screen), [2], 'screen 2 was what the window showed then')
})

test('a wrong number and a call that never was answer the same, word for word', async () => {
  const port = storage()
  await kept(port, screen(1, 0))
  const never = await flipped(port, { call: OTHER })
  for (const wrong of ['nope', '', CALL.toUpperCase(), `${CALL}00`])
    assert.deepEqual(await flipped(port, { call: wrong }), never, `flip ${wrong}`)
  const noScreen = await looked(port, { call: OTHER, screen: 1 })
  for (const wrong of ['nope', '', CALL.toUpperCase()])
    assert.deepEqual(await looked(port, { call: wrong, screen: 1 }), noScreen, `look ${wrong}`)
  assert.deepEqual(never, { screens: [] })
  assert.deepEqual(noScreen, { found: false })
})

test('a stretch that ends the moment a screen appears has that screen in it', async () => {
  const port = storage()
  await kept(port, screen(1, 0))
  await kept(port, screen(2, 4_000))
  assert.deepEqual((await flipped(port, { call: CALL, from: 1_000, to: 4_000 })).screens.map(one => one.screen), [1, 2])
  assert.deepEqual((await flipped(port, { call: CALL, from: 1_000, to: 3_999 })).screens.map(one => one.screen), [1])
})

test('a screen whose number is not one a kernel gives is not kept', async () => {
  const port = storage()
  for (const number of [0, -1, 1.5, '1', null, 10 ** 9])
    assert.deepEqual(await kept(port, { ...screen(1, 0), screen: number }), { kept: false }, String(number))
  assert.equal(port.held.size, 0)
})

test('a screen kept under a wrong number is not kept at all', async () => {
  const port = storage()
  assert.deepEqual(await kept(port, { ...screen(1, 0), call: 'nope' }), { kept: false })
  assert.equal(port.held.size, 0)
})

test('one call does not read another', async () => {
  const port = storage()
  await kept(port, screen(1, 0))
  await kept(port, { ...screen(1, 0), call: OTHER, line: 'the other call' })
  assert.equal((await looked(port, { call: CALL, screen: 1 })).screen.line, 'screen #1')
  assert.equal((await looked(port, { call: OTHER, screen: 1 })).screen.line, 'the other call')
  assert.equal((await flipped(port, { call: CALL })).screens.length, 1)
})

test('a number that is no screen of the call is not found', async () => {
  const port = storage()
  await kept(port, screen(1, 0))
  for (const number of [2, 0, -1, 1.5, '1', null])
    assert.deepEqual(await looked(port, { call: CALL, screen: number }), { found: false }, String(number))
})

test('more screens than one page of the store are all flipped', async () => {
  const port = storage()
  for (let number = 1; number <= 230; number += 1) await kept(port, screen(number, number * 1_000))
  const all = await flipped(port, { call: CALL })
  assert.equal(all.screens.length, 230)
  assert.equal(all.screens.at(-1).screen, 230)
})

test('a store that cannot answer is said so, not read as an empty call', async () => {
  const broken = { get: async () => ({ outcome: 'refused', reason: 'unavailable' }), put: async () => ({ outcome: 'refused', reason: 'unavailable' }), list: async () => ({ outcome: 'refused', reason: 'unavailable' }) }
  await assert.rejects(() => flipped(broken, { call: CALL }), /unavailable/u)
  await assert.rejects(() => looked(broken, { call: CALL, screen: 1 }), /unavailable/u)
  await assert.rejects(() => kept(broken, screen(1, 0)), /unavailable/u)
})
