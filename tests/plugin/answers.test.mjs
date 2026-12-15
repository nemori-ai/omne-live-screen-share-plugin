// Every answer a handler gives fits the result its own operation declares. One that does not is refused by the
// host on its way out: the page gets nothing, and what the handler took away as it answered is gone.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { protocol } from '../../plugin/server/protocol.js'
import { askSet, pointSet, watchSet } from '../../plugin/server/watches.js'
import { breaks } from './conforms.mjs'
import { storage } from './store.mjs'

const CALL = '0123456789abcdef0123456789abcdef'
const REF = { storage: 'media', key: 'k-1', mediaType: 'image/jpeg', bytes: '2048', digest: 'sha256:abc' }
const SCREEN = { call: CALL, screen: 1, stream: 1, since: 1200, keptAt: 1500, line: 'a window', ref: REF }

function world() {
  const ports = {
    storage: storage(),
    settings: { async read() { return { outcome: 'done', value: { found: false } } } },
    intake: { async give() { return { outcome: 'done', value: null } } },
  }
  const { contract, handlers } = protocol()
  const asked = async (name, body) => {
    assert.deepEqual(breaks(contract.operations[name].body, body), [], `the ${name} body`)
    const answer = await handlers[name](body, { ports })
    assert.equal(answer.outcome, 'succeeded')
    return breaks(contract.operations[name].result, answer.body)
  }
  return { ports, asked }
}

test('keep, show, flip, look and waited answer what they declare', async () => {
  const { ports, asked } = world()
  assert.deepEqual(await asked('keep', SCREEN), [])
  assert.deepEqual(await asked('show', { call: CALL, screen: 1, shows: 'marked', ref: REF }), [])
  assert.deepEqual(await asked('flip', { call: CALL, from: 0, to: 9000 }), [])
  assert.deepEqual(await asked('look', { call: CALL, screen: 1 }), [])
  assert.deepEqual(await asked('look', { call: CALL, screen: 7 }), [])
  await watchSet(ports.storage, { call: CALL, stillSeconds: 20 })
  assert.deepEqual(await asked('waited', { call: CALL, id: 1 }), [])
})

test('entry answers what it declares, taken or not', async () => {
  const { asked } = world()
  const said = { call: CALL, session: 's', request: 'r-1', text: 'one', contents: [REF] }
  assert.deepEqual(await asked('entry', said), [])
  assert.deepEqual(await asked('entry', { ...said, request: 'r-2', wake: true }), [])
  assert.deepEqual(await asked('entry', { ...said, request: 'r-3', contents: [], blind: true }), [])
})

test('watching answers what it declares with nothing waiting, and with everything the agent can ask for', async () => {
  const { ports, asked } = world()
  assert.deepEqual(await asked('watching', { call: CALL }), [])
  await asked('keep', SCREEN)
  assert.equal((await watchSet(ports.storage, { call: CALL, stillSeconds: 2.5 })).set, false, 'half a second is refused, not rounded')
  await watchSet(ports.storage, { call: CALL, stillSeconds: 20 })
  await pointSet(ports.storage, { call: CALL, x: 0.537, y: 0.4, words: '这个' })
  await askSet(ports.storage, { call: CALL })
  assert.deepEqual(await asked('watching', { call: CALL }), [])
  assert.deepEqual(await asked('did', { call: CALL, point: 1 }), [])
  assert.deepEqual(await asked('did', { call: CALL, asked: 1 }), [])
})
