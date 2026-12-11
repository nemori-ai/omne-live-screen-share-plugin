// The tool the agent waits on the shared window with.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { kept } from '../../plugin/server/timeline.js'
import { NO_TIMELINE, tools } from '../../plugin/server/tools.js'
import { watchesOf } from '../../plugin/server/watches.js'
import { CALL, OTHER, screen, storage } from './store.mjs'

const { wait } = tools().tools
const said = answer => answer.content.map(one => one.text).join('\n')

/** A store with one screen of this call: a call the timeline knows. */
async function filled() {
  const store = storage()
  await kept(store, screen(1, 1000))
  return { ports: { storage: store } }
}

test('it is declared as a tool that writes, and says what it can and cannot tell', () => {
  assert.equal(wait.effect, 'write')
  assert.match(wait.summary, /stops changing/u)
  assert.match(wait.summary, /yours to judge/u, 'it does not claim to know the thing finished')
})

test('waiting gives a number of this call and says what will happen', async () => {
  const where = await filled()
  const answer = await wait.run({ timeline: CALL, seconds: 20 }, where)
  assert.match(said(answer), /Waiting as 1\b/u)
  assert.match(said(answer), /shown the same screen for 20 seconds/u)
  assert.match(said(answer), /Nothing is being looked at meanwhile/u)
  assert.deepEqual(await watchesOf(where.ports.storage, CALL), [{ id: 1, stillSeconds: 20, state: 'waiting' }])
})

test('a length nothing could mean is said back, and nothing is waited for', async () => {
  const where = await filled()
  const answer = await wait.run({ timeline: CALL, seconds: 0 }, where)
  assert.match(said(answer), /^invalid: hold still for/u)
  assert.deepEqual(await watchesOf(where.ports.storage, CALL), [])
})

test('a timeline of no call answers the same as one of a call that never was', async () => {
  const where = await filled()
  assert.equal(said(await wait.run({ timeline: OTHER, seconds: 20 }, where)), NO_TIMELINE)
  assert.equal(said(await wait.run({ timeline: 'nonsense', seconds: 20 }, where)), NO_TIMELINE)
})

test('stopping says it stopped, and the window is no longer waited on', async () => {
  const where = await filled()
  await wait.run({ timeline: CALL, seconds: 20 }, where)
  assert.equal(said(await wait.run({ timeline: CALL, stop: 1 }, where)), 'Not waiting for 1 any more.')
  assert.deepEqual(await watchesOf(where.ports.storage, CALL), [])
})

test('stopping what is not waited for names what is, rather than saying it stopped', async () => {
  const where = await filled()
  await wait.run({ timeline: CALL, seconds: 20 }, where)
  await wait.run({ timeline: CALL, seconds: 5 }, where)
  const answer = said(await wait.run({ timeline: CALL, stop: 9 }, where))
  assert.match(answer, /Nothing of this call is waiting under 9\./u)
  assert.match(answer, /It is waiting for 1 \(20s\), 2 \(5s\)\./u)
})

test('stopping when nothing at all is waited for says so', async () => {
  const where = await filled()
  const answer = said(await wait.run({ timeline: CALL, stop: 1 }, where))
  assert.match(answer, /It is waiting for nothing\./u)
})
