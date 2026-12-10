// The line that goes with each entry so the agent behind the call can find the screens it was not shown.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LINE, PREFIX, SKILL, reminded } from '../../plugin/server/reminder.js'
import { tools } from '../../plugin/server/tools.js'
import { CALL } from './store.mjs'

test('an entry carries its words, then the line, and nothing else', () => {
  assert.equal(reminded({ text: 'the note', call: CALL }), `the note\n${LINE(CALL)}`)
})

test('the line is one line with the number of the timeline', () => {
  assert.equal(LINE(CALL).includes('\n'), false)
  assert.ok(LINE(CALL).startsWith(`[screen] timeline ${CALL}.`))
})

test('the line names each tool the plugin gives by its whole name, says they are not Screen, and names the skill', () => {
  for (const name of Object.keys(tools().tools)) assert.ok(LINE(CALL).includes(`${PREFIX}${name}`), name)
  assert.ok(LINE(CALL).includes('Screen is another tool'))
  assert.ok(LINE(CALL).endsWith(`Skill: ${SKILL}.`))
})

test('the line stays short: every entry carries it to the voice model too', () => {
  assert.ok(LINE(CALL).length <= 260, String(LINE(CALL).length))
})
