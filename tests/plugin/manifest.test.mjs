// The manifest and the code say the same names: a name that differs in one place is a tool no note points at.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { PREFIX, SKILL } from '../../plugin/server/reminder.js'
import { SOURCE } from '../../plugin/server/source.js'

const root = new URL('../../plugin/', import.meta.url)
const manifest = JSON.parse(readFileSync(new URL('plugin.json', root), 'utf8'))
const at = point => manifest.server.members.filter(member => member.point === point)

test('the tools are put under the prefix the line of a note names', () => {
  // The host takes a prefix of lower-case letters and digits that ends with two underscores, and no other.
  assert.match(PREFIX, /^[a-z][a-z0-9]*__$/u)
  assert.deepEqual(at('tool.entry-sources').map(member => member.key), [PREFIX])
})

test('the skill is put under the name the line names, and its own file says that name', () => {
  const [member, ...more] = at('skill.skills')
  assert.deepEqual(more, [])
  assert.equal(member.key, SKILL)
  const text = readFileSync(new URL(`${member.directory}/SKILL.md`, root), 'utf8')
  assert.match(text, new RegExp(`^---\\nname: ${SKILL}\\ndescription: .+\\n---\\n`, 'u'))
})

test('the input source is put under its own name', () => {
  assert.deepEqual(at('live.intake-sources').map(member => member.key), [SOURCE])
})

test('every member of code names a file that is there and a port the side asks for is one it uses', () => {
  for (const side of ['client', 'server'])
    for (const member of manifest[side].members)
      if (member.module !== undefined) assert.ok(existsSync(new URL(member.module, root)), member.module)
  assert.deepEqual(manifest.server.needs, ['storage', 'intake', 'settings'])
})
