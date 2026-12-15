// The two tools the agent behind the call reads the timeline with.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { kept, shown } from '../../plugin/server/timeline.js'
import { protocol } from '../../plugin/server/protocol.js'
import { BLIND_TIMELINE, NO_TIMELINE, chosen, tools } from '../../plugin/server/tools.js'
import { CALL, OTHER, ref, screen, storage } from './store.mjs'

const { history, picture } = tools().tools
const text = (...lines) => ({ content: [{ kind: 'text', text: lines.join('\n') }] })

/** A store with three screens; the second has a ring and a close-up, the third only a ring. */
async function filled() {
  const store = storage()
  for (const [number, since] of [[1, 1000], [2, 21_500], [3, 40_000]]) await kept(store, screen(number, since))
  await shown(store, { call: CALL, screen: 2, shows: 'marked', ref: ref('2m') })
  await shown(store, { call: CALL, screen: 2, shows: 'close-up', ref: ref('2c') })
  await shown(store, { call: CALL, screen: 3, shows: 'marked', ref: ref('3m') })
  return { ports: { storage: store } }
}

test('the declarations: both read, only the one that gives pictures says so', () => {
  assert.equal(history.effect, 'read')
  assert.equal(picture.effect, 'read')
  assert.equal(history.modalities, undefined)
  assert.deepEqual(picture.modalities, ['image'])
  assert.deepEqual(history.params.required, ['timeline'])
  assert.deepEqual(picture.params.required, ['timeline', 'screen'])
})

test('history lists every screen as one line, oldest first, and says which other pictures a screen has', async () => {
  assert.deepEqual(
    await history.run({ timeline: CALL }, await filled()),
    text(
      '3 screens, oldest first:',
      '1.0s window "Editor" screen #1: changed',
      '21.5s window "Editor" screen #2: changed (also kept: ring, close-up)',
      '40.0s window "Editor" screen #3: changed (also kept: ring)',
    ),
  )
})

test('history between two times lists the screens the window showed in that stretch', async () => {
  assert.deepEqual(
    await history.run({ timeline: CALL, from_seconds: 22, to_seconds: 30 }, await filled()),
    text('1 screen, oldest first:', '21.5s window "Editor" screen #2: changed (also kept: ring, close-up)'),
  )
})

test('a number that is no number and a number of no call are answered the same, by both tools', async () => {
  const given = await filled()
  const none = text(NO_TIMELINE)
  assert.deepEqual(await history.run({ timeline: OTHER }, given), none)
  assert.deepEqual(await history.run({ timeline: 'nope' }, given), none)
  assert.deepEqual(await picture.run({ timeline: OTHER, screen: 1 }, given), none)
  assert.deepEqual(await picture.run({ timeline: 'nope', screen: 1 }, given), none)
})

test('picture gives the line of the screen and a reference to its picture, never bytes', async () => {
  assert.deepEqual(await picture.run({ timeline: CALL, screen: 1 }, await filled()), {
    content: [
      { kind: 'text', text: '1.0s window "Editor" screen #1: changed' },
      { kind: 'image', ref: ref(1) },
    ],
  })
})

test('picture of several screens gives them in order, each line before its picture', async () => {
  assert.deepEqual(await picture.run({ timeline: CALL, screen: 2, to_screen: 3 }, await filled()), {
    content: [
      { kind: 'text', text: '21.5s window "Editor" screen #2: changed' },
      { kind: 'image', ref: ref(2) },
      { kind: 'text', text: '40.0s window "Editor" screen #3: changed' },
      { kind: 'image', ref: ref(3) },
    ],
  })
})

test('picture of a screen that was not kept says so and still gives the ones that were', async () => {
  assert.deepEqual(await picture.run({ timeline: CALL, screen: 3, to_screen: 4 }, await filled()), {
    content: [
      { kind: 'text', text: '40.0s window "Editor" screen #3: changed' },
      { kind: 'image', ref: ref(3) },
      { kind: 'text', text: 'screen #4 is not on this timeline.' },
    ],
  })
})

test('picture takes at most eight screens at once and gives none past that', async () => {
  assert.deepEqual(
    await picture.run({ timeline: CALL, screen: 1, to_screen: 9 }, await filled()),
    text('screens 1 to 9 are 9 screens: ask for at most 8 at once.'),
  )
})

test('a screen number that is no whole number from 1, or an end before the start, is said so', async () => {
  const given = await filled()
  const wrong = text('screen and to_screen are whole numbers from 1, and to_screen is not before screen.')
  assert.deepEqual(await picture.run({ timeline: CALL, screen: 0 }, given), wrong)
  assert.deepEqual(await picture.run({ timeline: CALL, screen: 3, to_screen: 2 }, given), wrong)
  assert.deepEqual(await picture.run({ timeline: CALL, screen: 1.5 }, given), wrong)
})

// Which picture of a screen goes back, for what was asked and what the screen has: one row a cell.
const WHOLE = ref('w')
const MARKED = ref('m')
const NEAR = ref('n')
const NO_RING = 'no ring was drawn on this screen: the pointer did not rest on it while the person spoke.'
const NO_NEAR = 'no close-up was made of this screen: the pointer did not rest on it while the person spoke.'
for (const [asked, has, gives, says] of [
  // Nothing asked: the whole window as it was kept, whatever else the screen has.
  [{}, {}, WHOLE, ''],
  [{}, { marked: MARKED, closeUp: NEAR }, WHOLE, ''],
  [{ view: 'whole' }, {}, WHOLE, ''],
  [{ view: 'whole' }, { marked: MARKED, closeUp: NEAR }, WHOLE, ''],
  // The rings were asked for.
  [{ pointer: true }, { marked: MARKED }, MARKED, ''],
  [{ pointer: true }, { marked: MARKED, closeUp: NEAR }, MARKED, ''],
  [{ pointer: true }, { closeUp: NEAR }, WHOLE, NO_RING],
  [{ pointer: true }, {}, WHOLE, NO_RING],
  [{ view: 'whole', pointer: true }, { marked: MARKED }, MARKED, ''],
  // The close-up was asked for; with no close-up the rings are the nearest there is, and it says so.
  [{ view: 'close-up' }, { closeUp: NEAR }, NEAR, ''],
  [{ view: 'close-up' }, { marked: MARKED, closeUp: NEAR }, NEAR, ''],
  [{ view: 'close-up' }, { marked: MARKED }, MARKED, NO_NEAR],
  [{ view: 'close-up' }, {}, WHOLE, NO_NEAR],
  [{ view: 'close-up', pointer: true }, { marked: MARKED, closeUp: NEAR }, NEAR, ''],
  [{ view: 'close-up', pointer: true }, { marked: MARKED }, MARKED, NO_NEAR],
  [{ view: 'close-up', pointer: true }, {}, WHOLE, NO_NEAR],
])
  test(`asked ${JSON.stringify(asked)} of a screen with ${Object.keys(has).join(' and ') || 'nothing more'}`, () => {
    assert.deepEqual(chosen({ ref: WHOLE }, has, asked), { ref: gives, says })
  })

test('a view that is neither whole nor close-up is said so', async () => {
  assert.deepEqual(
    await picture.run({ timeline: CALL, screen: 1, view: 'zoom' }, await filled()),
    text('view is whole or close-up.'),
  )
})

test('picture asked for the close-up gives it, and says when a screen has none', async () => {
  const given = await filled()
  assert.deepEqual(await picture.run({ timeline: CALL, screen: 2, view: 'close-up' }, given), {
    content: [
      { kind: 'text', text: '21.5s window "Editor" screen #2: changed' },
      { kind: 'image', ref: ref('2c') },
    ],
  })
  const none = await picture.run({ timeline: CALL, screen: 1, view: 'close-up' }, given)
  assert.deepEqual(none.content, [
    { kind: 'text', text: `1.0s window "Editor" screen #1: changed\n${NO_NEAR}` },
    { kind: 'image', ref: ref(1) },
  ])
})

test('a time on the call clock that is no number is said, not ignored', async () => {
  const given = await filled()
  const said = text('from_seconds and to_seconds are times on the call clock, in seconds.')
  assert.deepEqual(await history.run({ timeline: CALL, from_seconds: 'soon' }, given), said)
  assert.deepEqual(await history.run({ timeline: CALL, to_seconds: null }, given), said)
})

test('while every shared window is blind, history and picture refuse earlier screens until a visible screen or note returns', async () => {
  const given = await filled()
  const ports = { ...given.ports, intake: { give: async () => ({ outcome: 'done' }) } }
  const { entry } = protocol().handlers

  await entry(
    {
      call: CALL,
      session: 'ses_1',
      request: 'r-blind',
      text: '[screen] While this was said (52.0s to 55.0s on the call clock):\nWindow "Editor" cannot be seen now: watching is paused.',
      contents: [],
      blind: true,
    },
    { ports },
  )
  assert.deepEqual(await history.run({ timeline: CALL }, given), text(BLIND_TIMELINE))
  assert.deepEqual(await picture.run({ timeline: CALL, screen: 1 }, given), text(BLIND_TIMELINE))

  await entry(
    {
      call: CALL,
      session: 'ses_1',
      request: 'r-vis',
      text: '[screen] While this was said (58.0s to 60.0s on the call clock):\nWindow "Editor": screen #3 is unchanged. No picture is attached.',
      contents: [],
    },
    { ports },
  )
  const restored = await picture.run({ timeline: CALL, screen: 3 }, given)
  assert.equal(restored.content[1].kind, 'image')
})

