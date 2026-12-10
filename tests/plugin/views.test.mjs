// The other pictures of a kept screen: the one with rings and the close-up, kept beside it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { flipped, kept, shown, viewsOf } from '../../plugin/server/timeline.js'
import { CALL, OTHER, ref, screen, storage } from './store.mjs'

test('a picture with rings and a close-up are kept by the screen they are of', async () => {
  const store = storage()
  await kept(store, screen(2, 5000))
  assert.deepEqual(await shown(store, { call: CALL, screen: 2, shows: 'marked', ref: ref('m') }), { kept: true })
  assert.deepEqual(await shown(store, { call: CALL, screen: 2, shows: 'close-up', ref: ref('c') }), { kept: true })
  assert.deepEqual(await viewsOf(store, CALL, 2), { marked: ref('m'), closeUp: ref('c') })
})

test('a newer one of the same kind takes the place of the older', async () => {
  const store = storage()
  await kept(store, screen(2, 5000))
  await shown(store, { call: CALL, screen: 2, shows: 'marked', ref: ref('m1') })
  await shown(store, { call: CALL, screen: 2, shows: 'marked', ref: ref('m2') })
  assert.deepEqual(await viewsOf(store, CALL, 2), { marked: ref('m2') })
})

test('a screen with no other picture has none, and they do not show as screens of the timeline', async () => {
  const store = storage()
  await kept(store, screen(1, 1000))
  await kept(store, screen(2, 5000))
  await shown(store, { call: CALL, screen: 2, shows: 'marked', ref: ref('m') })
  assert.deepEqual(await viewsOf(store, CALL, 1), {})
  assert.equal((await flipped(store, { call: CALL })).screens.length, 2)
})

test('a kind that is neither, a number that is no number and a screen number that is none keep nothing', async () => {
  const store = storage()
  const before = store.held.size
  assert.deepEqual(await shown(store, { call: CALL, screen: 2, shows: 'whole', ref: ref('x') }), { kept: false })
  assert.deepEqual(await shown(store, { call: 'nope', screen: 2, shows: 'marked', ref: ref('x') }), { kept: false })
  assert.deepEqual(await shown(store, { call: CALL, screen: 0, shows: 'marked', ref: ref('x') }), { kept: false })
  assert.equal(store.held.size, before)
  assert.deepEqual(await viewsOf(store, OTHER, 2), {})
  assert.deepEqual(await viewsOf(store, 'nope', 2), {})
})
