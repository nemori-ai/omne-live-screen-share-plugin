// What one call used, as the plugin's own server side counts it: one test a cell.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { counted, tallyOf } from '../../plugin/server/tally.js'
import { CALL, OTHER, storage } from './store.mjs'

const NOTHING = { screens: 0, pictures: 0, entries: 0, bytes: 0 }

test('a call nobody watched in has counted nothing, and a number that is no number the same', async () => {
  const store = storage()
  assert.deepEqual(await tallyOf(store, CALL), NOTHING)
  assert.deepEqual(await tallyOf(store, 'nope'), NOTHING)
})

test('a screen that was kept counts one screen and its bytes', async () => {
  const store = storage()
  await counted(store, { call: CALL, of: 'screen', bytes: 19_791 })
  assert.deepEqual(await tallyOf(store, CALL), { screens: 1, pictures: 0, entries: 0, bytes: 19_791 })
})

test('a picture made for a sentence counts a picture, not a screen', async () => {
  const store = storage()
  await counted(store, { call: CALL, of: 'picture', bytes: 8000 })
  assert.deepEqual(await tallyOf(store, CALL), { screens: 0, pictures: 1, entries: 0, bytes: 8000 })
})

test('an entry the call took counts an entry and no bytes', async () => {
  const store = storage()
  await counted(store, { call: CALL, of: 'entry' })
  assert.deepEqual(await tallyOf(store, CALL), { ...NOTHING, entries: 1 })
})

test('what was counted adds up, and each call counts its own', async () => {
  const store = storage()
  await counted(store, { call: CALL, of: 'screen', bytes: 100 })
  await counted(store, { call: CALL, of: 'screen', bytes: 200 })
  await counted(store, { call: CALL, of: 'picture', bytes: 50 })
  await counted(store, { call: CALL, of: 'entry' })
  await counted(store, { call: OTHER, of: 'screen', bytes: 900 })
  assert.deepEqual(await tallyOf(store, CALL), { screens: 2, pictures: 1, entries: 1, bytes: 350 })
  assert.deepEqual(await tallyOf(store, OTHER), { screens: 1, pictures: 0, entries: 0, bytes: 900 })
})

test('a kind that is none, a number that is no number, and bytes that are no number count nothing', async () => {
  const store = storage()
  await counted(store, { call: CALL, of: 'something', bytes: 1 })
  await counted(store, { call: 'nope', of: 'screen', bytes: 1 })
  await counted(store, { call: CALL, of: 'screen', bytes: 'a lot' })
  assert.deepEqual(await tallyOf(store, CALL), NOTHING)
  assert.equal(store.held.size, 0)
})
