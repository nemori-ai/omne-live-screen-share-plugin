// Every file the plugin ships is parsed here. The modules of the client side are loaded by the app, not by these
// tests, so a syntax error in one of them shows up only as a plugin that does not install.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const root = new URL('../../plugin/', import.meta.url).pathname

/** Every `.js` under the plugin, in order, by its path from the plugin's own root. */
function scripts(where = '') {
  return readdirSync(join(root, where), { withFileTypes: true }).flatMap(one =>
    one.isDirectory() ? scripts(join(where, one.name)) : one.name.endsWith('.js') ? [join(where, one.name)] : [],
  )
}

const found = scripts()

test('the plugin ships more than a handful of scripts', () => {
  assert.ok(found.length >= 8, found.join(' '))
})

for (const one of found)
  test(`${one} parses`, () => {
    execFileSync(process.execPath, ['--check', join(root, one)], { stdio: 'pipe' })
  })
