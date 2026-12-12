// The ring tool: a place is given in pixels of a screen's picture and kept as a fraction of the window.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { kept } from '../../plugin/server/timeline.js'
import { NO_TIMELINE, tools } from '../../plugin/server/tools.js'
import { pointOf } from '../../plugin/server/watches.js'
import { CALL, OTHER, screen, storage } from './store.mjs'

const { here, picture } = tools().tools
const said = answer => answer.content[0].text

/** Screen #1 of window 1 is 1280×800; screen #2 of window 2 is 640×1280; screen #3 has no size recorded. */
async function filled() {
  const store = storage()
  await kept(store, { ...screen(1, 1000), width: 1280, height: 800 })
  await kept(store, { ...screen(2, 2000), stream: 2, width: 640, height: 1280 })
  return { store, where: { ports: { storage: store } } }
}

test('the declaration: it writes, and needs the timeline and the two pixels', () => {
  assert.equal(here.effect, 'write')
  assert.deepEqual(here.params.required, ['timeline', 'x', 'y'])
  assert.match(here.params.properties.x.description, /Pixels from the left edge/u)
})

test('a place in pixels of the screen it names is kept as that fraction of that window', async () => {
  const { store, where } = await filled()
  const answer = await here.run({ timeline: CALL, screen: 1, x: 320, y: 600, words: '这个' }, where)
  assert.match(said(answer), /^Marked on screen #1\. .*labelled 这个/u)
  assert.deepEqual(await pointOf(store, CALL), { id: 1, stream: 1, x: 0.25, y: 0.75, words: '这个' })
})

test('naming no screen, the pixels are of the newest one, which may be another shape', async () => {
  const { store, where } = await filled()
  assert.match(said(await here.run({ timeline: CALL, x: 320, y: 320 }, where)), /^Marked on screen #2\./u)
  assert.deepEqual(await pointOf(store, CALL), { id: 1, stream: 2, x: 0.5, y: 0.25, words: '' })
})

test('the edges of the picture are places; one pixel past them is not', async () => {
  const { store, where } = await filled()
  for (const [x, y] of [[0, 0], [1280, 800]])
    assert.match(said(await here.run({ timeline: CALL, screen: 1, x, y }, where)), /^Marked/u)
  for (const [x, y] of [[1281, 10], [10, 801], [-1, 10], [10, -1], ['320', 10], [Number.NaN, 10], [undefined, 10]]) {
    const before = await pointOf(store, CALL)
    assert.equal(
      said(await here.run({ timeline: CALL, screen: 1, x, y }, where)),
      'x is from 0 to 1280 and y from 0 to 800: the picture of screen #1 is 1280×800 pixels, counted from its top left.',
    )
    assert.deepEqual(await pointOf(store, CALL), before, 'a place that was refused replaces nothing')
  }
})

test('a fraction is not taken for a pixel silently: it marks the top left corner, where a fraction would land', async () => {
  // 0.5 is a pixel half a pixel from the corner. It is inside the picture, so it is marked there and the reply
  // names the screen and its size is in the note: the tool does not guess which unit was meant.
  const { store, where } = await filled()
  await here.run({ timeline: CALL, screen: 1, x: 0.5, y: 0.5 }, where)
  const at = await pointOf(store, CALL)
  assert.ok(at.x < 0.001 && at.y < 0.001)
})

test('a screen whose picture has no recorded size cannot be marked, and says to use words', async () => {
  const { store, where } = await filled()
  await kept(store, screen(3, 3000))
  assert.equal(
    said(await here.run({ timeline: CALL, screen: 3, x: 10, y: 10 }, where)),
    'The size of the picture of screen #3 was not recorded, so no place on it can be marked. Say where it is in words.',
  )
  assert.equal(await pointOf(store, CALL), undefined)
})

test('a number that is no call answers as every tool does', async () => {
  const { where } = await filled()
  assert.equal(said(await here.run({ timeline: OTHER, x: 1, y: 1 }, where)), NO_TIMELINE)
  assert.equal(said(await here.run({ timeline: 'nonsense', x: 1, y: 1 }, where)), NO_TIMELINE)
})

test('the picture tool says how many pixels the whole window is, and not for a close-up', async () => {
  const { where } = await filled()
  const whole = await picture.run({ timeline: CALL, screen: 1 }, where)
  assert.equal(said(whole), '1.0s window "Editor" screen #1: changed (1280×800 pixels)')
  const near = await picture.run({ timeline: CALL, screen: 1, view: 'close-up' }, where)
  assert.match(said(near), /^1\.0s window "Editor" screen #1: changed\n/u)
})
