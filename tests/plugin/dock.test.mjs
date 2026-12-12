// The one line above the composer: what it says in each state, and when it says nothing.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lineOf } from '../../plugin/client/dock.js'

const SOME = { screens: 3, pictures: 2, entries: 7, bytes: 61_000 }
const NOTHING = { screens: 0, pictures: 0, entries: 0, bytes: 0 }

// Every cell of: what the call is doing (four) × what this plugin has counted (none or some) × which preset.
for (const [state, tally, preset, says] of [
  ['idle', NOTHING, 'lean', ''],
  ['idle', NOTHING, 'full', ''],
  ['idle', SOME, 'lean', '这一通看了 3 屏，交出 7 次，共 61 KB'],
  ['idle', SOME, 'full', '这一通看了 3 屏，交出 7 次，共 61 KB'],
  ['in-call', NOTHING, 'lean', ''],
  ['in-call', NOTHING, 'full', ''],
  ['in-call', SOME, 'lean', ''],
  ['in-call', SOME, 'full', ''],
  ['watching', NOTHING, 'lean', '看着这个窗口，还没留下画面'],
  ['watching', NOTHING, 'full', '看着这个窗口，还没留下画面'],
  ['watching', SOME, 'lean', '看着这个窗口：3 屏，交出 7 次，共 61 KB'],
  ['watching', SOME, 'full', '看着这个窗口（准）：3 屏，交出 7 次，共 61 KB'],
  ['watching', SOME, 'prime', '看着这个窗口（精）：3 屏，交出 7 次，共 61 KB'],
  ['watching', NOTHING, 'prime', '看着这个窗口，还没留下画面'],
  ['idle', SOME, 'prime', '这一通看了 3 屏，交出 7 次，共 61 KB'],
  ['blind', NOTHING, 'lean', '看不了这个窗口'],
  ['blind', NOTHING, 'full', '看不了这个窗口'],
  ['blind', SOME, 'lean', '看不了这个窗口：3 屏，交出 7 次，共 61 KB'],
  ['blind', SOME, 'full', '看不了这个窗口：3 屏，交出 7 次，共 61 KB'],
])
  test(`${state} with ${tally === NOTHING ? 'nothing' : 'some'} counted on ${preset} says ${says === '' ? 'nothing' : says}`, () => {
    assert.equal(lineOf({ state, tally, preset }), says)
  })

test('the bytes are said in whole kilobytes, and in megabytes once they are that many', () => {
  const said = tally => lineOf({ state: 'idle', tally, preset: 'lean' })
  assert.equal(said({ ...SOME, bytes: 999 }), '这一通看了 3 屏，交出 7 次，共 1 KB')
  assert.equal(said({ ...SOME, bytes: 1_500_000 }), '这一通看了 3 屏，交出 7 次，共 1.5 MB')
})

test('a state this plugin does not know says nothing: it never guesses at the person', () => {
  assert.equal(lineOf({ state: 'something', tally: SOME, preset: 'lean' }), '')
})
