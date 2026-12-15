import assert from 'node:assert/strict'
import { test } from 'node:test'
import { didBody, entryBody, keepBody, placeOf, showBody, waitedBody, watchingBody, windowFor } from '../../plugin/client/bodies.js'
import { protocol } from '../../plugin/server/protocol.js'

const fieldsOf = name => protocol().contract.operations[name].body.fields
const requiredOf = name =>
  Object.entries(fieldsOf(name))
    .filter(([, field]) => field.optional !== true)
    .map(([key]) => key)

const anything = { call: 'c', session: 's', request: 'r', text: 't', contents: [], screen: 1, stream: 1, since: 1, keptAt: 1, line: 'l', ref: {}, shows: 'marked', id: 1, point: 1, asked: 1 }
const SENT = { keep: keepBody, show: showBody, waited: waitedBody, watching: watchingBody, entry: entryBody, did: didBody }

for (const [name, body] of Object.entries(SENT)) {
  test(`the ${name} body carries every field the ${name} operation requires`, () => {
    const sent = body(anything)
    assert.deepEqual(requiredOf(name).filter(key => !Object.hasOwn(sent, key)), [])
  })

  test(`the ${name} body sends no field the ${name} operation does not know`, () => {
    const sent = body({ ...anything, wake: true, blind: true })
    assert.deepEqual(Object.keys(sent).filter(key => !Object.hasOwn(fieldsOf(name), key)), [])
  })
}

test('wake and blind are sent only when they are true', () => {
  assert.equal(Object.hasOwn(entryBody({ wake: false, blind: false }), 'wake'), false)
  assert.equal(Object.hasOwn(entryBody({ wake: false, blind: false }), 'blind'), false)
  assert.equal(entryBody({ wake: true }).wake, true)
  assert.equal(entryBody({ blind: true }).blind, true)
})

test('every operation of the contract has a body the page builds, so none is sent by hand', () => {
  assert.deepEqual(
    Object.keys(protocol().contract.operations).filter(name => !Object.hasOwn(SENT, name)),
    ['flip', 'look'],
    'flip and look are asked by the tools on the server side, not by the page',
  )
})

test('did names only what was done', () => {
  assert.deepEqual(didBody({ call: 'c', point: 3 }), { call: 'c', point: 3 })
  assert.deepEqual(didBody({ call: 'c', asked: 2 }), { call: 'c', asked: 2 })
})

test('a place tells the page which window it was read off, and says nothing of a window when there was none', () => {
  assert.deepEqual(placeOf({ point: [{ id: 2, stream: 3, x: 250, y: 500, words: '这个' }] }), {
    id: 2,
    stream: 3,
    x: 0.25,
    y: 0.5,
    words: '这个',
  })
  assert.deepEqual(placeOf({ point: [{ id: 2, x: 250, y: 500, words: '' }] }), { id: 2, x: 0.25, y: 0.5, words: '' })
  assert.equal(placeOf({ point: [] }), undefined)
})

test('a place is drawn on the window whose stream it names, not on the window of that number', () => {
  // The page holds lent windows by what the host calls them, each with the number of its stream: the two are
  // different numbers. A real call drew nothing because one was looked up as the other.
  const streams = new Map([['lend-a', 1], ['lend-b', 2]])
  assert.equal(windowFor(streams, { stream: 1 }), 'lend-a')
  assert.equal(windowFor(streams, { stream: 2 }), 'lend-b')
  assert.equal(windowFor(streams, {}), 'lend-b', 'naming no stream, the newest window')
  assert.equal(windowFor(streams, { stream: 3 }), undefined, 'a stream no window has is drawn nowhere')
  assert.equal(windowFor(new Map(), {}), undefined)
})

test('a kept screen carries the size read off its picture, and none when the bytes say none', () => {
  // A JPEG of 1280 by 800, down to its frame header: start, a frame of eight bits, 800 high, 1280 wide.
  const picture = Uint8Array.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x03, 0x20, 0x05, 0x00, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1])
  const sent = keepBody({ ...anything, picture })
  assert.deepEqual([sent.width, sent.height], [1280, 800])
  assert.equal(Object.hasOwn(sent, 'picture'), false, 'the bytes went to the media store, not into this body')
  assert.equal(Object.hasOwn(keepBody({ ...anything, picture: Uint8Array.from([1, 2, 3, 4]) }), 'width'), false)
  assert.equal(Object.hasOwn(keepBody(anything), 'width'), false)
})
