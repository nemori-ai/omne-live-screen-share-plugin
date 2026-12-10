// What the person can set, as the host reads it from the manifest, and what the plugin makes of what they set.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { DEFINITION, PRESET, PROVIDER, presetOf } from '../../plugin/server/settings.js'

const manifest = JSON.parse(readFileSync(new URL('../../plugin/plugin.json', import.meta.url), 'utf8'))
const [member, ...more] = manifest.server.members.filter(each => each.point === 'settings.independent')

test('one declaration, under the key the host reads it by: the provider and the definition', () => {
  assert.deepEqual(more, [])
  assert.equal(member.key, JSON.stringify([PROVIDER, DEFINITION]))
  assert.equal(member.data.providerId, PROVIDER)
  assert.equal(member.data.definitionId, DEFINITION)
  assert.equal(member.data.version, '1')
})

test('one group and one item, the item in that group and named as the code reads it back', () => {
  assert.deepEqual(member.data.groups.map(group => group.id), ['watching'])
  assert.deepEqual(member.data.items.map(item => item.id), [PRESET])
  assert.equal(member.data.items[0].groupId, 'watching')
})

test('the item is an ordinary preference with a default and every word the host shows', () => {
  const [item] = member.data.items
  assert.equal(item.category, 'preference')
  assert.equal(item.sensitivity, 'ordinary')
  assert.equal(item.merge, 'override')
  assert.deepEqual(item.valueSchema, { type: 'boolean' })
  assert.deepEqual(item.default, { kind: 'value', value: false })
  assert.deepEqual(Object.keys(item.presentation).toSorted(), ['adoption', 'clear', 'description', 'impact', 'title'])
  for (const [name, said] of Object.entries(item.presentation)) assert.notEqual(said, '', name)
})

test('the words say when a new value takes hold: the next call, not this one', () => {
  const [item] = member.data.items
  assert.equal(item.presentation.adoption, 'next-read')
  assert.ok(item.presentation.impact.includes('下一通'))
})

/** The port as the host lends it: every answer is `{ outcome, value }`. */
const port = value => ({ settings: { read: async () => value } })

test('set on, a call runs the full preset; set off, left alone, or not readable, the lean one', async () => {
  assert.equal(await presetOf(port({ outcome: 'done', value: { found: true, value: true } })), 'full')
  assert.equal(await presetOf(port({ outcome: 'done', value: { found: true, value: false } })), 'lean')
  assert.equal(await presetOf(port({ outcome: 'done', value: { found: false } })), 'lean')
  assert.equal(await presetOf(port({ outcome: 'refused', reason: 'not-declared: …' })), 'lean')
  assert.equal(await presetOf(port({ outcome: 'unavailable', reason: '…' })), 'lean')
})

test('a value that is not a boolean is the lean one: the plugin reads a setting as no more than it says', async () => {
  for (const value of ['full', 1, {}, null])
    assert.equal(await presetOf(port({ outcome: 'done', value: { found: true, value } })), 'lean')
})
