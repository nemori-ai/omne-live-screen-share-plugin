// What the tab of a session tells the line above the composer, and what a state of the watching means there.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { meaning, watchedIn, watching, whenWatchedChanges } from '../../plugin/client/watched.js'

test('a session nothing is watched in has nothing to say', () => {
  assert.equal(watchedIn('ses_none'), undefined)
})

test('what the tab says is what the line reads, and saying nothing takes it away', () => {
  watching('ses_1', { call: 'c1', state: 'watching' })
  assert.deepEqual(watchedIn('ses_1'), { call: 'c1', state: 'watching' })
  watching('ses_1', undefined)
  assert.equal(watchedIn('ses_1'), undefined)
})

test('each session has its own', () => {
  watching('ses_a', { call: 'ca', state: 'watching' })
  watching('ses_b', { call: 'cb', state: 'blind' })
  assert.deepEqual(watchedIn('ses_a'), { call: 'ca', state: 'watching' })
  assert.deepEqual(watchedIn('ses_b'), { call: 'cb', state: 'blind' })
})

test('whoever reads is told of every change, and is told no more once it lets go', () => {
  let told = 0
  const stop = whenWatchedChanges(() => (told += 1))
  watching('ses_c', { call: 'cc', state: 'watching' })
  watching('ses_c', undefined)
  assert.equal(told, 2)
  stop()
  watching('ses_c', { call: 'cc', state: 'watching' })
  assert.equal(told, 2)
})

// Every state of the watching, and what the line makes of it.
for (const [kind, means] of [
  ['shut', 'in-call'],
  ['asking', 'in-call'],
  ['waiting', 'in-call'],
  ['watching', 'watching'],
  ['paused', 'blind'],
  ['over', 'blind'],
  ['something', 'in-call'],
])
  test(`a watching that is ${kind} means ${means}`, () => assert.equal(meaning(kind), means))
