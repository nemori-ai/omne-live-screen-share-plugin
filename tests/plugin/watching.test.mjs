import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SHUT, saying, stepped } from '../../plugin/client/watching.mjs'

const after = (state, ...events) => events.reduce((now, event) => stepped(now, event).state, state)
const effectsOf = (state, event) => stepped(state, event).effects.map(one => one.kind)

const watching = () =>
  after(
    SHUT,
    { kind: 'start' },
    { kind: 'lent', lend: 'lend-1' },
    { kind: 'settled', answer: { kind: 'watching', app: 'Editor', title: 'notes.txt' } },
  )

test('asking, being lent, and the person picking', () => {
  assert.deepEqual(effectsOf(SHUT, { kind: 'start' }), ['ask'])
  const asking = after(SHUT, { kind: 'start' })
  assert.equal(asking.kind, 'asking')
  assert.deepEqual(effectsOf(asking, { kind: 'lent', lend: 'lend-1' }), ['settle'])
  const held = watching()
  assert.equal(held.kind, 'watching')
  assert.deepEqual(held.window, { app: 'Editor', title: 'notes.txt' })
})

test('the first frame is asked for as soon as the window is picked, and not twice', () => {
  const waiting = after(SHUT, { kind: 'start' }, { kind: 'lent', lend: 'lend-1' })
  assert.deepEqual(effectsOf(waiting, { kind: 'settled', answer: { kind: 'watching' } }), ['opened', 'take'])
  // One is in flight, so a tick asks for nothing.
  assert.deepEqual(effectsOf(watching(), { kind: 'tick' }), [])
  const idle = after(watching(), { kind: 'frame', answer: { kind: 'frame' } })
  assert.deepEqual(effectsOf(idle, { kind: 'tick' }), ['take'])
})

test('holding shift asks for a second window at once, and keeps the first', () => {
  const waiting = after(SHUT, { kind: 'start' }, { kind: 'lent', lend: 'lend-1' })
  const answer = { kind: 'watching', app: 'Shop', title: 'cart', more: true }
  assert.deepEqual(effectsOf(waiting, { kind: 'settled', answer }), ['opened', 'take', 'ask'])
  assert.equal(stepped(waiting, { kind: 'settled', answer }).state.kind, 'watching')
})

test('a person who does not pick ends it, and says why', () => {
  const waiting = after(SHUT, { kind: 'start' }, { kind: 'lent', lend: 'lend-1' })
  const over = after(waiting, { kind: 'settled', answer: { kind: 'ended', why: 'person-did-not-pick' } })
  assert.deepEqual(over, { kind: 'over', why: 'person-did-not-pick' })
  assert.equal(saying(over), 'Watching ended: person-did-not-pick')
})

test('a lend refused outright ends it before anything is watched', () => {
  const asking = after(SHUT, { kind: 'start' })
  assert.deepEqual(after(asking, { kind: 'lent', lend: undefined, why: 'no-permission' }), {
    kind: 'over',
    why: 'no-permission',
  })
})

test('what the person paused only the person starts again', () => {
  const paused = after(watching(), { kind: 'frame', answer: { kind: 'paused', why: 'the-person-paused-it' } })
  assert.equal(paused.kind, 'paused')
  assert.equal(saying(paused), 'Watching is paused. Only you can start it again.')
  // A tick while paused asks for nothing: the page is not to nag.
  assert.deepEqual(effectsOf(paused, { kind: 'tick' }), [])
  // A frame that does come means they lifted it.
  assert.equal(after(paused, { kind: 'frame', answer: { kind: 'frame' } }).kind, 'watching')
})

test('a frame that could not be taken this once does not end the lend', () => {
  const after_one = after(watching(), { kind: 'frame', answer: { kind: 'cannot-take-this-one', why: 'busy' } })
  assert.equal(after_one.kind, 'watching')
  assert.deepEqual(effectsOf(watching(), { kind: 'frame', answer: { kind: 'cannot-take-this-one' } }), ['unseen'])
})

test('the window going ends it and says so once', () => {
  assert.deepEqual(effectsOf(watching(), { kind: 'frame', answer: { kind: 'ended', why: 'target-gone' } }), [
    'unseen',
    'closed',
  ])
  assert.deepEqual(after(watching(), { kind: 'frame', answer: { kind: 'ended', why: 'target-gone' } }), {
    kind: 'over',
    why: 'target-gone',
  })
})

test('the page letting go releases whatever it holds, and from nothing releases nothing', () => {
  assert.deepEqual(effectsOf(watching(), { kind: 'stop' }), ['release'])
  assert.deepEqual(effectsOf(SHUT, { kind: 'stop' }), [])
  assert.deepEqual(effectsOf(after(SHUT, { kind: 'start' }), { kind: 'stop' }), [])
})

test('every state answers every event with a state of its own', () => {
  const states = [
    SHUT,
    { kind: 'asking' },
    { kind: 'waiting', lend: 'l' },
    { kind: 'watching', lend: 'l', window: { app: 'a', title: 't' }, inflight: false },
    { kind: 'paused', lend: 'l', window: { app: 'a', title: 't' }, why: 'paused' },
    { kind: 'over', why: 'page-let-go' },
  ]
  const events = [
    { kind: 'start' },
    { kind: 'lent', lend: 'l' },
    { kind: 'settled', answer: { kind: 'watching' } },
    { kind: 'frame', answer: { kind: 'frame' } },
    { kind: 'tick' },
    { kind: 'stop' },
  ]
  const kinds = new Set()
  for (const state of states)
    for (const event of events) {
      const found = stepped(state, event)
      assert.ok(typeof found.state?.kind === 'string', `${state.kind} + ${event.kind}`)
      assert.ok(Array.isArray(found.effects), `${state.kind} + ${event.kind}`)
      kinds.add(`${state.kind}/${event.kind}`)
      assert.equal(typeof saying(found.state), 'string')
    }
  assert.equal(kinds.size, 36, 'six states by six events')
})
