// What becomes of an entry handed into the call, for each answer and each thing still owed: one test a cell.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NOTHING, handedOver } from '../../plugin/client/handing.js'

const entry = (request, text, contents = []) => ({ request, text, contents })

/** A give that answers from a script, one answer a call, and keeps what it was called with. */
function scripted(...answers) {
  const calls = []
  const give = async asked => {
    calls.push(asked)
    const answer = answers[calls.length - 1]
    if (answer === undefined) throw new Error(`give was called ${calls.length} times, more than scripted`)
    return answer
  }
  return { give, calls }
}

const TAKEN = { fate: 'taken', why: '' }
const FAST = { fate: 'refused', why: 'too-fast: wait 400 ms' }
const UNKNOWN = { fate: 'unknown', why: '' }

test('nothing owed, taken: handed once as it is, nothing is left', async () => {
  const { give, calls } = scripted(TAKEN)
  const after = await handedOver(NOTHING, entry('c-1', 'one'), give)
  assert.deepEqual(calls, [entry('c-1', 'one')])
  assert.deepEqual(after, { state: NOTHING, fate: 'taken', why: '' })
})

test('nothing owed, refused: its words wait for the next entry', async () => {
  const { give } = scripted(FAST)
  const after = await handedOver(NOTHING, entry('c-1', 'one'), give)
  assert.deepEqual(after, { state: { unsaid: 'one', owed: undefined }, fate: 'refused', why: FAST.why })
})

test('words that waited go in front of the next entry, under the new request', async () => {
  const { give, calls } = scripted(TAKEN)
  const after = await handedOver({ unsaid: 'one', owed: undefined }, entry('c-2', 'two'), give)
  assert.deepEqual(calls, [entry('c-2', 'one\ntwo')])
  assert.deepEqual(after.state, NOTHING)
})

test('nothing owed, unknown: handed again under the same request, and taken then', async () => {
  const { give, calls } = scripted(UNKNOWN, TAKEN)
  const after = await handedOver(NOTHING, entry('c-1', 'one'), give)
  assert.deepEqual(calls, [entry('c-1', 'one'), entry('c-1', 'one')])
  assert.deepEqual(after, { state: NOTHING, fate: 'taken', why: '' })
})

test('unknown twice: the entry is owed as it was handed, and its words are not put into another', async () => {
  const { give } = scripted(UNKNOWN, UNKNOWN)
  const after = await handedOver(NOTHING, entry('c-1', 'one', ['r']), give)
  assert.deepEqual(after, {
    state: { unsaid: '', owed: entry('c-1', 'one', ['r']) },
    fate: 'unknown',
    why: '',
  })
})

test('an owed entry is handed first under its own request; taken, the next goes as it is', async () => {
  const { give, calls } = scripted(TAKEN, TAKEN)
  const owed = entry('c-1', 'one')
  const after = await handedOver({ unsaid: '', owed }, entry('c-2', 'two'), give)
  assert.deepEqual(calls, [owed, entry('c-2', 'two')])
  assert.deepEqual(after, { state: NOTHING, fate: 'taken', why: '' })
})

test('an owed entry the call now says it did not take: its words go in front of the next', async () => {
  const { give, calls } = scripted({ fate: 'refused', why: 'source-off: x' }, TAKEN)
  const after = await handedOver({ unsaid: '', owed: entry('c-1', 'one') }, entry('c-2', 'two'), give)
  assert.deepEqual(calls[1], entry('c-2', 'one\ntwo'))
  assert.deepEqual(after.state, NOTHING)
})

test('an owed entry still unknown is let go, said so, and never handed as another entry', async () => {
  const { give, calls } = scripted(UNKNOWN, TAKEN)
  const after = await handedOver({ unsaid: '', owed: entry('c-1', 'one') }, entry('c-2', 'two'), give)
  assert.deepEqual(calls, [entry('c-1', 'one'), entry('c-2', 'two')])
  assert.deepEqual(after, { state: NOTHING, fate: 'taken', why: '', lost: 'c-1' })
})

test('a give that throws is an answer not known', async () => {
  let calls = 0
  const give = async () => {
    calls += 1
    throw new Error('the connection dropped')
  }
  const after = await handedOver(NOTHING, entry('c-1', 'one'), give)
  assert.equal(calls, 2)
  assert.equal(after.fate, 'unknown')
  assert.deepEqual(after.state.owed, entry('c-1', 'one'))
})
