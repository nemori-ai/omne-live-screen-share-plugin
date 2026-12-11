// The moment before the plugin's own server side can be reached, and the moment it is given up on. Neither is
// silence: this says which of the two the tab is in, from what it knows.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { reaching } from '../../plugin/client/reaching.js'

test('before the first answer the tab says it is being connected', () => {
  assert.deepEqual(reaching({ tried: 0, gave: false }), { kind: 'reaching', said: '正在接上看屏幕' })
})

test('while it is being tried again it still says that, not something new each turn', () => {
  assert.deepEqual(reaching({ tried: 7, gave: false }), { kind: 'reaching', said: '正在接上看屏幕' })
})

test('once it is given up on it says so, and says what the person can do', () => {
  const said = reaching({ tried: 20, gave: true })
  assert.equal(said.kind, 'gave-up')
  assert.match(said.said, /接不上/u)
  assert.match(said.said, /重新打开/u)
})

test('once it has answered the tab says nothing: a thing that works says nothing', () => {
  assert.deepEqual(reaching({ tried: 3, gave: false, reached: true }), { kind: 'reached', said: '' })
})
