// The state word of an entry is the app's own, not this plugin's: the same fate reads the same everywhere.
// These are the words of `STATE_LABELS` in the host's ui-kit; a change there is a change here, on purpose.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FATE } from '../../plugin/client/fate.js'

test('every fate of an entry carries a status the shared row knows', () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(FATE).map(([fate, one]) => [fate, one.status])),
    { taken: 'done', refused: 'stopped', unknown: 'failed' },
  )
})

test('the words of a fate are the app’s own words for that state', () => {
  assert.equal(FATE.taken.label, '已处理')
  assert.equal(FATE.refused.label, '已停止')
  assert.equal(FATE.unknown.label, '结果不明')
})

test('the verb stays this plugin’s own: it says what happened here, which no shared word covers', () => {
  assert.match(FATE.taken.verb, /说了一句/u)
  assert.match(FATE.refused.verb, /没交进去/u)
  assert.match(FATE.unknown.verb, /不知道交进去没有/u)
})
