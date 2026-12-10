// What the server side says of one entry, for each answer the port `intake` gives, and what it hands that port.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fateOf, protocol } from '../../plugin/server/protocol.js'
import { reminded } from '../../plugin/server/reminder.js'
import { SOURCE } from '../../plugin/server/source.js'
import { storage } from './store.mjs'

test('done is taken', () => {
  assert.deepEqual(fateOf({ outcome: 'done', value: null }), { fate: 'taken', why: '' })
})

test('refused took nothing, and the reason goes with it', () => {
  assert.deepEqual(fateOf({ outcome: 'refused', reason: 'too-fast: wait 400 ms' }), {
    fate: 'refused',
    why: 'too-fast: wait 400 ms',
  })
})

test('unavailable took nothing', () => {
  assert.deepEqual(fateOf({ outcome: 'unavailable', reason: 'Live cannot answer now' }), {
    fate: 'refused',
    why: 'Live cannot answer now',
  })
})

test('unknown, and an answer of no known kind, are not known: neither taken nor refused', () => {
  assert.deepEqual(fateOf({ outcome: 'unknown' }), { fate: 'unknown', why: '' })
  assert.deepEqual(fateOf(undefined), { fate: 'unknown', why: '' })
  assert.deepEqual(fateOf({ outcome: 'later' }), { fate: 'unknown', why: '' })
})

const CALL = '0123456789abcdef0123456789abcdef'

/** The ports a handler is given: a store, and an intake that answers from a script and keeps what it was handed. */
function given(...answers) {
  const handed = []
  return {
    handed,
    ports: {
      storage: storage(),
      intake: {
        give: async input => {
          handed.push(input)
          return answers[handed.length - 1]
        },
      },
    },
  }
}
const said = (request, text) => ({ call: CALL, session: 'ses_1', request, text, contents: [{ key: 'k' }] })

test('entry hands the port this plugin’s source, the session, the request and the originals, and answers its fate', async () => {
  const { handed, ports } = given({ outcome: 'refused', reason: 'source-off: the person turned it off' })
  const answer = await protocol().handlers.entry(said('c-9', 'one'), { ports })
  assert.deepEqual(
    handed.map(({ entry, ...rest }) => ({ ...rest, contents: entry.contents })),
    [{ source: SOURCE, session: 'ses_1', request: 'c-9', contents: [{ key: 'k' }] }],
  )
  assert.deepEqual(answer, {
    outcome: 'succeeded',
    body: { fate: 'refused', why: 'source-off: the person turned it off' },
  })
})

test('every entry goes in with the line after its words, the same whether it is the first or handed again', async () => {
  const { handed, ports } = given({ outcome: 'unknown' }, { outcome: 'done' }, { outcome: 'done' })
  const { entry } = protocol().handlers
  await entry(said('c-1', 'one'), { ports })
  await entry(said('c-1', 'one'), { ports })
  await entry(said('c-2', 'two'), { ports })
  assert.deepEqual(
    handed.map(each => each.entry.text),
    [reminded({ text: 'one', call: CALL }), reminded({ text: 'one', call: CALL }), reminded({ text: 'two', call: CALL })],
  )
})

test('an entry whose call is no number is refused and nothing is handed in', async () => {
  const { handed, ports } = given()
  const answer = await protocol().handlers.entry({ ...said('c-1', 'one'), call: 'nope' }, { ports })
  assert.equal(answer.body.fate, 'refused')
  assert.deepEqual(handed, [])
})

test('the reason of an entry may be empty: the rule of the result takes a text of no characters', () => {
  // The host refuses an empty value under the rule `text`, and answers a commit whose result it refuses as unknown.
  assert.equal(fateOf({ outcome: 'done' }).why, '')
  assert.deepEqual(protocol().contract.operations.entry.result.fields.why, { rule: { kind: 'string' } })
})
