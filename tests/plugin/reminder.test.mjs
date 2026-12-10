// The line that goes with each entry so the agent behind the call can find the screens it was not shown.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LINE, PREFIX, SKILL, reminded } from '../../plugin/server/reminder.js'
import { tools } from '../../plugin/server/tools.js'
import { CALL } from './store.mjs'

test('the line says, in this order: the timeline, what to fetch and with what, what it is not, and the skill', () => {
  assert.equal(
    LINE('0123456789abcdef0123456789abcdef'),
    '[screen] timeline 0123456789abcdef0123456789abcdef. Fetch only screens you were not shown, through Tools: ' +
      'sharedwindow__history lists them, sharedwindow__picture gives one. Screen is another tool: it pictures the ' +
      "server's own machine. Skill: shared-window.",
  )
})

test('an entry carries its words, then the line, and nothing else', () => {
  assert.equal(reminded({ text: 'the note', call: CALL }), `the note\n${LINE(CALL)}`)
})

test('the line is one line that names this call', () => {
  assert.equal(LINE(CALL).includes('\n'), false)
  assert.ok(LINE(CALL).includes(CALL))
})

test('every tool the plugin gives is named in the line by its whole name', () => {
  for (const name of Object.keys(tools().tools)) assert.ok(LINE(CALL).includes(`${PREFIX}${name}`), name)
})

test('the line stays short: every entry carries it to the voice model too', () => {
  assert.ok(LINE(CALL).length <= 260, String(LINE(CALL).length))
})

test('the skill the line names is the one the plugin carries', () => {
  assert.equal(SKILL, 'shared-window')
  assert.ok(LINE(CALL).endsWith(`Skill: ${SKILL}.`))
})
