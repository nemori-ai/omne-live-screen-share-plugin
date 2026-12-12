// What the person can set, as the host reads it from the manifest, and what the plugin makes of what they set.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { DEFINITION, PRESET, PRESETS, PROVIDER, presetOf } from '../../plugin/server/settings.js'

const manifest = JSON.parse(readFileSync(new URL('../../plugin/plugin.json', import.meta.url), 'utf8'))
const [member, ...more] = manifest.server.members.filter(each => each.point === 'settings.independent')

test('one declaration, under the key the host reads it by: the provider and the definition', () => {
  assert.deepEqual(more, [])
  assert.equal(member.key, JSON.stringify([PROVIDER, DEFINITION]))
  assert.equal(member.data.providerId, PROVIDER)
  assert.equal(member.data.definitionId, DEFINITION)
  assert.equal(member.data.version, '2')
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
  assert.deepEqual(item.valueSchema, { type: 'string', enum: PRESETS })
  assert.deepEqual(item.default, { kind: 'value', value: 'lean' })
  assert.deepEqual(Object.keys(item.presentation).toSorted(), ['adoption', 'clear', 'description', 'enumLabels', 'impact', 'title'])
  for (const [name, said] of Object.entries(item.presentation)) assert.notEqual(said, '', name)
})

test('each preset the person can pick has a name and a line that says what it costs them', () => {
  const [item] = member.data.items
  // The host refuses a choice whose labels are not exactly its values, and says nothing of why.
  assert.deepEqual(item.presentation.enumLabels.map(label => label.value), PRESETS)
  for (const label of item.presentation.enumLabels) {
    assert.deepEqual(Object.keys(label).toSorted(), ['description', 'title', 'value'])
    assert.notEqual(label.title, '')
    assert.notEqual(label.description, '')
  }
  assert.equal(new Set(item.presentation.enumLabels.map(label => label.title)).size, PRESETS.length)
})

test('the words say when a new value takes hold: the next call, not this one', () => {
  const [item] = member.data.items
  assert.equal(item.presentation.adoption, 'next-read')
  assert.ok(item.presentation.impact.includes('下一通'))
})

/** The port as the host lends it: every answer is `{ outcome, value }`. */
const port = value => ({ settings: { read: async () => value } })

test('a call runs the preset the person picked; left alone or not readable, the lean one', async () => {
  for (const preset of PRESETS)
    assert.equal(await presetOf(port({ outcome: 'done', value: { found: true, value: preset } })), preset)
  assert.equal(await presetOf(port({ outcome: 'done', value: { found: false } })), 'lean')
  assert.equal(await presetOf(port({ outcome: 'refused', reason: 'not-declared: …' })), 'lean')
  assert.equal(await presetOf(port({ outcome: 'unavailable', reason: '…' })), 'lean')
})

test('a value that is none of the presets is the lean one: the plugin reads a setting as no more than it says', async () => {
  for (const value of ['best', 'FULL', true, 1, {}, null])
    assert.equal(await presetOf(port({ outcome: 'done', value: { found: true, value } })), 'lean')
})
