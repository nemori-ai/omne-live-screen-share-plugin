// What the server side says of one entry, for each answer the port `intake` gives, and what it hands that port.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fateOf, protocol } from '../../plugin/server/protocol.js'
import { SOURCE } from '../../plugin/server/source.js'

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

test('entry hands the port this plugin’s source, the session, the entry and the request, and answers its fate', async () => {
  const given = []
  const ports = {
    intake: {
      give: async input => {
        given.push(input)
        return { outcome: 'refused', reason: 'source-off: the person turned it off' }
      },
    },
  }
  const body = { session: 'ses_1', request: 'c-9', text: 'one', contents: [{ key: 'k' }] }
  const answer = await protocol().handlers.entry(body, { ports })
  assert.deepEqual(given, [
    { source: SOURCE, session: 'ses_1', entry: { text: 'one', contents: [{ key: 'k' }] }, request: 'c-9' },
  ])
  assert.deepEqual(answer, {
    outcome: 'succeeded',
    body: { fate: 'refused', why: 'source-off: the person turned it off' },
  })
})

test('the reason of an entry may be empty: the rule of the result takes a text of no characters', () => {
  // The host refuses an empty value under the rule `text`, and answers a commit whose result it refuses as unknown.
  assert.equal(fateOf({ outcome: 'done' }).why, '')
  assert.deepEqual(protocol().contract.operations.entry.result.fields.why, { rule: { kind: 'string' } })
})
