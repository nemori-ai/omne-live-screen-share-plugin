// The line that goes with each entry so the agent behind the call can find the screens it was not shown.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { LINE, PREFIX, SKILL, reminded } from '../../plugin/server/reminder.js'
import { tools } from '../../plugin/server/tools.js'
import { CALL } from './store.mjs'

// Two read this line: the model of the call, which never sees a screen, and the worker, which fetches them.
test('the line says, in this order: the timeline, what the call is to do, what the worker is to do, and the skill', () => {
  assert.equal(
    LINE('0123456789abcdef0123456789abcdef'),
    '[screen] timeline 0123456789abcdef0123456789abcdef. The pictures above went to the worker, not to you: on the ' +
      'call you see no screen, and the share is working. A worker can look at one, but only after you hand over a ' +
      'delegation: until you do, nobody is looking and you have no answer. ' +
      'Worker, through Tools, for screens you were not shown: sharedwindow__history, ' +
      "sharedwindow__picture; sharedwindow__wait says when the window goes still. Screen pictures the " +
      "server's machine. Skill: shared-window.",
  )
})

test('the line tells the call what it cannot do before it tells the worker what to do', () => {
  const line = LINE(CALL)
  assert.ok(line.indexOf('hand over a delegation') < line.indexOf('Worker,'), line)
})

test('an entry carries its words, then the line, and nothing else', () => {
  assert.equal(reminded({ text: 'the note', call: CALL }), `the note\n${LINE(CALL)}`)
})

test('the line is one line that names this call', () => {
  assert.equal(LINE(CALL).includes('\n'), false)
  assert.ok(LINE(CALL).includes(CALL))
})

test('the line names the tools a worker answers a note with, and the skill that holds the rest', () => {
  for (const name of ['history', 'picture', 'wait']) assert.ok(LINE(CALL).includes(`${PREFIX}${name}`), name)
  assert.ok(LINE(CALL).includes(`Skill: ${SKILL}`))
})

test('every tool the plugin gives is written in the skill, whether or not the line names it', () => {
  const skill = readFileSync(new URL('../../plugin/skills/shared-window/SKILL.md', import.meta.url), 'utf8')
  for (const name of Object.keys(tools().tools)) assert.ok(skill.includes(`${PREFIX}${name}`), name)
})

test('the line stays short: every entry carries it to the voice model too', () => {
  assert.ok(LINE(CALL).length <= 500, String(LINE(CALL).length))
})

test('the skill the line names is the one the plugin carries', () => {
  assert.equal(SKILL, 'shared-window')
  assert.ok(LINE(CALL).endsWith(`Skill: ${SKILL}.`))
})
