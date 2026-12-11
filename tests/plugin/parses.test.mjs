// Every file the plugin ships is parsed here. The modules of the client side are loaded by the app, not by these
// tests, so a syntax error in one of them shows up only as a plugin that does not install.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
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

// The host takes only these from a package: anything else makes the whole plugin refuse to publish, and only a
// real deployment says so. The suffixes are the host's, read from its own refusal.
const TAKEN = new Set(['.js', '.css', '.json', '.wasm', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico'])

/** Every file under the plugin, by its path from the plugin's own root. */
function shipped(where = '') {
  return readdirSync(join(root, where), { withFileTypes: true }).flatMap(one =>
    one.isDirectory() ? shipped(join(where, one.name)) : [join(where, one.name)],
  )
}

test('every file the plugin ships is of a kind the host takes', () => {
  // A skill is markdown by definition and the host takes it under `skills/`; everywhere else only these kinds.
  const strange = shipped()
    .filter(one => !one.startsWith('skills/'))
    .filter(one => !TAKEN.has(one.slice(one.lastIndexOf('.')).toLowerCase()))
  assert.deepEqual(strange, [], `the host would refuse the whole package for these: ${strange.join(' ')}`)
})

// What the render reaches for must exist where the render is. `step` and `start` live inside the effect that owns
// the call, so the render may only reach them through `held`: naming them bare throws when a person clicks, which
// is legal JavaScript, invisible to a parse and quiet in the tests.
test('the render of the tab reaches the loop only through held', () => {
  const text = readFileSync(join(root, 'client/panel.js'), 'utf8')
  const effect = text.indexOf('React.useEffect(')
  const render = text.lastIndexOf('return React.createElement(')
  assert.ok(effect > 0, 'the panel no longer has the effect that owns the call')
  assert.ok(render > effect, 'the panel no longer draws after that effect')
  const drawn = text.slice(render)
  const bare = [...drawn.matchAll(/(?<![.\w])(step|start)\(/gu)].map(one => one[1])
  assert.deepEqual(bare, [], `the render calls these without held: ${bare.join(' ')}`)
})
