// What the server side says of one entry, for each answer the port `intake` gives, and what it hands that port.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { placeOf } from '../../plugin/client/bodies.js'
import { fateOf, protocol } from '../../plugin/server/protocol.js'
import { reminded } from '../../plugin/server/reminder.js'
import { SOURCE } from '../../plugin/server/source.js'
import { askSet, pointSet, watchSet } from '../../plugin/server/watches.js'
import { screen, storage } from './store.mjs'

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
    handed.map(({ entry, ...rest }) => ({ ...rest, contents: entry.contents, quiet: entry.quiet })),
    [{ source: SOURCE, session: 'ses_1', request: 'c-9', contents: [{ key: 'k' }], quiet: true }],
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

test('what a call is waiting for comes back with the line of readings', async () => {
  const store = storage()
  const { handlers } = protocol()
  const ports = { storage: store, settings: { async read() { return { outcome: 'done', value: { found: false } } } } }
  await watchSet(store, { call: CALL, stillSeconds: 20 })
  const answer = await handlers.watching({ call: CALL }, { ports })
  assert.deepEqual(answer.body.watches, [{ id: 1, stillSeconds: 20 }])
})

test('a call waiting for nothing says so rather than leaving the field out', async () => {
  const { handlers } = protocol()
  const ports = { storage: storage(), settings: { async read() { return { outcome: 'done', value: { found: false } } } } }
  const answer = await handlers.watching({ call: CALL }, { ports })
  assert.deepEqual(answer.body.watches, [])
})

test('an entry marked to wake hands it over now; one that is not says nothing of waking', async () => {
  const given = []
  const ports = {
    storage: storage(),
    intake: { async give(one) { given.push(one.entry); return { outcome: 'done' } } },
  }
  const { handlers } = protocol()
  await handlers.entry({ call: CALL, session: 's', request: 'r', text: 'went still', contents: [], wake: true }, { ports })
  await handlers.entry({ call: CALL, session: 's', request: 'r', text: 'said something', contents: [] }, { ports })
  assert.equal(given[0].wake, true)
  assert.equal('wake' in given[1], false, 'an ordinary entry does not carry the field at all')
})

test('a watch the device answered stops the call waiting for it', async () => {
  const store = storage()
  const { handlers } = protocol()
  const ports = { storage: store }
  await watchSet(store, { call: CALL, stillSeconds: 20 })
  assert.deepEqual((await handlers.waited({ call: CALL, id: 1 }, { ports })).body, { stopped: true })
  // Saying so twice says it stopped nothing the second time, rather than pretending it stopped something.
  assert.deepEqual((await handlers.waited({ call: CALL, id: 1 }, { ports })).body, { stopped: false })
})

test('where to point comes back with every reading until the page says it drew it', async () => {
  const store = storage()
  const { handlers } = protocol()
  const ports = { storage: store, settings: { async read() { return { outcome: 'done', value: { found: false } } } } }
  await pointSet(store, { call: CALL, x: 0.6, y: 0.4, words: '这个' })
  // The line above the composer reads the same operation and draws nothing: it must not use the place up.
  await handlers.watching({ call: CALL }, { ports })
  const first = await handlers.watching({ call: CALL }, { ports })
  assert.deepEqual(first.body.point, [{ id: 1, x: 600, y: 400, words: '这个' }])
  assert.deepEqual(placeOf(first.body), { id: 1, x: 0.6, y: 0.4, words: '这个' }, 'the page gives the device the place the agent gave')
  assert.deepEqual((await handlers.did({ call: CALL, point: 1 }, { ports })).body, { taken: true })
  const again = await handlers.watching({ call: CALL }, { ports })
  assert.deepEqual(again.body.point, [], 'the page draws each place once')
  assert.equal(placeOf(again.body), undefined)
})

test('the agent asking for a window comes back with every reading until the page says it put the picker up', async () => {
  const store = storage()
  const { handlers } = protocol()
  const ports = { storage: store, settings: { async read() { return { outcome: 'done', value: { found: false } } } } }
  await askSet(store, { call: CALL })
  await handlers.watching({ call: CALL }, { ports })
  assert.deepEqual((await handlers.watching({ call: CALL }, { ports })).body.asked, [1])
  assert.deepEqual((await handlers.did({ call: CALL, asked: 1 }, { ports })).body, { taken: true })
  assert.deepEqual((await handlers.watching({ call: CALL }, { ports })).body.asked, [], 'the person is asked once')
})

test('saying something was done that was not waiting takes nothing', async () => {
  const { handlers } = protocol()
  const ports = { storage: storage() }
  assert.deepEqual((await handlers.did({ call: CALL, point: 4 }, { ports })).body, { taken: false })
  assert.deepEqual((await handlers.did({ call: CALL }, { ports })).body, { taken: false })
})

test('an entry naming a screen whose size the timeline has goes in with that size', async () => {
  const { handed, ports } = given({ outcome: 'done' }, { outcome: 'done' })
  const { entry, keep } = protocol().handlers
  await keep({ ...screen(1, 1000), width: 1280, height: 800 }, { ports })
  await keep(screen(2, 2000), { ports })
  await entry(said('c-1', 'picture 1: screen #1 (first screen)'), { ports })
  await entry(said('c-2', 'picture 1: screen #2 (changed)'), { ports })
  assert.match(handed[0].entry.text, /\n\[screen\] Picture sizes in pixels.*screen #1 is 1280×800\.$/u)
  // The second screen came with no size: nothing is said of ringing rather than a size made up.
  assert.equal(handed[1].entry.text.includes('Picture sizes'), false)
})
