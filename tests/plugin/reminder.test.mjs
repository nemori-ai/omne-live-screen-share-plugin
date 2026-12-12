// The line that goes with each entry so the agent behind the call can find the screens it was not shown.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { LINE, PREFIX, RING, SKILL, namedIn, reminded } from '../../plugin/server/reminder.js'
import { tools } from '../../plugin/server/tools.js'
import { CALL } from './store.mjs'

// Two read this line: the model of the call, which never sees a screen, and the worker, which fetches them.
test('the line says, in this order: the timeline, what the call is to do, what the worker is to do, and the skill', () => {
  assert.equal(
    LINE('0123456789abcdef0123456789abcdef'),
    '[screen] timeline 0123456789abcdef0123456789abcdef. The pictures above went to the worker, not to you: ' +
      'on the call you see no screen, and the share is working. Anything about that screen — reading it, ' +
      'waiting on it, ringing a place on it for the person to see — a worker does, and only after you hand ' +
      'over a delegation saying what you want done. Until you do, nobody is looking and you have no answer. ' +
      'Do not say you cannot: hand over. Worker, Tools under sharedwindow__. Skill: shared-window.',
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

test('the line says what a worker can do at all: fetch a screen, wait on the window, ring a place', () => {
  // By the prefix, not by each name. A call that reads this line and is asked for something it does not
  // mention says it cannot — which is what a real call did before the ring was named here.
  assert.ok(LINE(CALL).includes(PREFIX))
  assert.match(LINE(CALL), /reading it/u)
  assert.match(LINE(CALL), /waiting on it/u)
  assert.match(LINE(CALL), /ringing a place on it/u)
  // A real call, asked to ring a button, answered that it could not. It must hand over instead of refusing.
  assert.match(LINE(CALL), /Do not say you cannot: hand over/u)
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

test('a note that names pictures of a known size also says how many pixels each is', () => {
  const sizes = [{ screen: 1, width: 1280, height: 800 }, { screen: 4, width: 960, height: 707 }]
  assert.equal(RING(sizes), '[screen] Picture sizes in pixels, for sharedwindow__here: screen #1 is 1280×800, screen #4 is 960×707.')
  assert.equal(reminded({ text: 'the note', call: CALL, sizes }), `the note\n${LINE(CALL)}\n${RING(sizes)}`)
  assert.equal(reminded({ text: 'the note', call: CALL, sizes: [] }), `the note\n${LINE(CALL)}`)
})

test('the size line names the tool that takes pixels, by its real name', () => {
  assert.ok(Object.hasOwn(tools().tools, 'here'))
  assert.ok(RING([{ screen: 1, width: 2, height: 3 }]).includes(`${PREFIX}here`))
})

test('the size line stays short: every entry with a picture carries it to the voice model too', () => {
  assert.ok(RING([{ screen: 12, width: 1280, height: 800 }, { screen: 13, width: 1280, height: 800 }]).length <= 120)
})

test('the screens a note names are read off its words, each once, in order', () => {
  const note = 'Window "A":\n  picture 1: screen #3 (changed)\n  picture 2: screen #1\n  screen #3 again'
  assert.deepEqual(namedIn(note), [3, 1])
  assert.deepEqual(namedIn('no picture came with this'), [])
})
