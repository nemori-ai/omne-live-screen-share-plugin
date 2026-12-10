import assert from 'node:assert/strict'
import { test } from 'node:test'
import { added, measured, spent, tokensOf } from './usage.mjs'

/** A record of the shape the host writes, with the tokens it names. */
const record = ({ input = 0, output = 0, cacheRead = 0, cacheWrite = 0, cost = '0', unknown = [] }) => ({
  source: 'model',
  usage: [
    ['input', input],
    ['output', output],
    ['cache-read', cacheRead],
    ['cache-write', cacheWrite],
    ['reasoning', 0],
  ].map(([name, many]) =>
    unknown.includes(name)
      ? { name, state: 'unknown', unit: 'token' }
      : { name, state: 'known', lexeme: String(many), unit: 'token' },
  ),
  cost: { state: 'known', lexeme: cost, unit: 'openrouter-credit' },
})

test('a measure the host knows is its number; one it does not know is not a number', () => {
  assert.equal(measured({ state: 'known', lexeme: '16853' }), 16853)
  assert.ok(Number.isNaN(measured({ state: 'unknown', unit: 'token' })))
  assert.ok(Number.isNaN(measured(undefined)))
})

test('the tokens of a record are read by name from the list it carries', () => {
  const found = tokensOf(record({ input: 3, output: 9, cacheWrite: 16_853 }))
  assert.equal(found.input, 3)
  assert.equal(found.output, 9)
  assert.equal(found['cache-read'], 0)
  assert.equal(found['cache-write'], 16_853)
})

test('a kind the record does not carry at all is not a number, not a zero', () => {
  assert.ok(Number.isNaN(tokensOf({ usage: [{ name: 'input', state: 'known', lexeme: '5' }] })['cache-read']))
  assert.ok(Number.isNaN(tokensOf({}).input))
})

test('three parts of what was read, and what share of it the cache held', () => {
  const found = spent([
    record({ input: 100, cacheRead: 900, cacheWrite: 50, cost: '0.01' }),
    record({ input: 300, cacheRead: 700, cost: '0.02' }),
  ])
  assert.equal(found.calls, 2)
  assert.equal(found.readAnew, 400)
  assert.equal(found.cacheRead, 1_600)
  assert.equal(found.cacheWrite, 50)
  assert.ok(Math.abs(found.hitShare - 0.8) < 1e-9, `${found.hitShare}`)
  assert.ok(Math.abs(found.cost - 0.03) < 1e-9)
  assert.equal(found.costUnmeasured, 0)
})

test('what the host did not measure is counted as unmeasured, never as none', () => {
  const found = spent([record({ input: 100, unknown: ['cache-read'] }), record({ input: 50 })])
  assert.equal(found.readAnew, 150)
  assert.equal(found.cacheRead, 0, 'one record said nothing, the other said zero')
  assert.equal(found.unmeasured['cache-read'], 1)
  assert.equal(found.unmeasured.input, 0)
})

test('no records at all is no calls and no share', () => {
  const found = spent([])
  assert.equal(found.calls, 0)
  assert.ok(Number.isNaN(found.hitShare))
  assert.deepEqual(spent(undefined), found)
})

test('what watching added, kind by kind', () => {
  const watching = [record({ input: 500, cacheRead: 2_000, cacheWrite: 400, cost: '0.05' }), record({ input: 200, cacheRead: 1_000, cost: '0.02' })]
  const without = [record({ input: 100, cacheRead: 900, cacheWrite: 50, cost: '0.01' })]
  const more = added(watching, without)
  assert.equal(more.calls, 1)
  assert.equal(more.readAnew, 600)
  assert.equal(more.cacheRead, 2_100)
  assert.equal(more.cacheWrite, 350)
  assert.ok(Math.abs(more.cost - 0.06) < 1e-9)
})
