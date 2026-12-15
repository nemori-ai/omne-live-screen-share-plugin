// End-to-end production pipeline check: real compiled plugin/client/kernel.wasm -> client bodies -> server protocol -> server tools & SKILL.md.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { entryBody, keepBody, showBody } from '../../plugin/client/bodies.js'
import { protocol } from '../../plugin/server/protocol.js'
import { BLIND_TIMELINE, tools } from '../../plugin/server/tools.js'
import { pixels, png } from '../../scripts/lib/screens.mjs'
import { breaks } from './conforms.mjs'
import { CALL, storage } from './store.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..')
if (!existsSync(join(root, 'plugin', 'client', 'kernel.js')) || !existsSync(join(root, 'plugin', 'client', 'kernel.wasm'))) {
  execFileSync('node', [join(root, 'scripts', 'build-plugin.mjs')], { cwd: root, stdio: 'ignore' })
}
const { default: initWasm, Device } = await import('../../plugin/client/kernel.js')
await initWasm({ module_or_path: readFileSync(join(root, 'plugin', 'client', 'kernel.wasm')) })

function harness() {
  const store = storage()
  const handed = []
  let seq = 0
  const upload = bytes => {
    seq += 1
    return {
      storage: 'media',
      key: `obj-${String(seq)}`,
      mediaType: 'image/jpeg',
      bytes: String(bytes.length),
      digest: `sha256:e2e-${String(seq)}`,
    }
  }
  const ports = {
    storage: store,
    intake: {
      async give(input) {
        handed.push(input)
        return { outcome: 'done', value: null }
      },
    },
  }
  const { contract, handlers } = protocol()
  const refs = new Map()
  let req = 0

  async function pump(effects) {
    for (const effect of effects) {
      if (effect.kind === 'keep') {
        const ref = upload(effect.picture)
        refs.set(effect.screen, ref)
        const body = keepBody({ call: CALL, ...effect, ref })
        assert.deepEqual(breaks(contract.operations.keep.body, body), [])
        await handlers.keep(body, { ports })
      }
      if (effect.kind === 'entry') {
        for (const view of effect.views ?? []) {
          if (view.picture === null) continue
          const ref = upload(view.picture)
          const body = showBody({ call: CALL, ...view, ref })
          assert.deepEqual(breaks(contract.operations.show.body, body), [])
          await handlers.show(body, { ports })
        }
        const contents = []
        for (const one of effect.pictures ?? []) {
          const ref = one.picture === null ? refs.get(one.screen) : upload(one.picture)
          contents.push(ref)
          if (one.picture !== null) {
            const body = showBody({ call: CALL, ...one, ref })
            assert.deepEqual(breaks(contract.operations.show.body, body), [])
            await handlers.show(body, { ports })
          }
        }
        req += 1
        const body = entryBody({
          call: CALL,
          session: 'ses_e2e',
          request: `req-${String(req)}`,
          text: effect.text,
          contents,
          blind: effect.blind === true,
        })
        assert.deepEqual(breaks(contract.operations.entry.body, body), [])
        await handlers.entry(body, { ports })
      }
    }
  }

  return { ports, handed, refs, pump, tools: tools().tools }
}

test('Lean preset archives marked views onto the server timeline without adding upfront entry pictures, locks timeline while blind, and unlocks on resume', async () => {
  const { ports, handed, refs, pump, tools: { history, picture } } = harness()
  const device = new Device('lean')
  const screen1 = png(1280, 800, pixels(1280, 800, 21, false))
  const screen2 = png(1280, 800, pixels(1280, 800, 22, true))

  await pump(device.opened(1, 'Shop · Secret Invoice #9981'))
  await pump(device.frame(1, 0, screen1))
  await pump(device.frame(1, 500, screen1))
  // User rests pointer on screen #1 silently before navigating to screen #2.
  for (let at = 1000; at <= 1800; at += 100) await pump(device.pointer(1, at, 3200, 4500))
  await pump(device.pointer(1, 1900, -1, -1))

  // Navigate to screen #2 and settle.
  await pump(device.frame(1, 2500, screen2))
  await pump(device.frame(1, 3000, screen2))
  await pump(device.frame(1, 3500, screen2))

  // Turn 1: User asks on screen #2 about what they pointed at back on screen #1.
  await pump(device.speechStart(4000))
  await pump(device.speechEnd(5200))

  assert.equal(handed.length, 1)
  const turn1 = handed[0].entry
  // Lean sends only screen #2 (1 picture, no redundant 1x close-up, no upfront screen #1 image tokens).
  assert.equal(turn1.contents.length, 1)
  assert.match(turn1.text, /earlier pointer on screen #1 \(1280×800\): pixel \(/u)
  assert.match(turn1.text, /timeline screens not attached above/u)

  // Worker calls sharedwindow__picture({ screen: 1, pointer: true }) and receives the archived ringed JPEG, NOT the unmarked whole screen!
  const pulled = await picture.run({ timeline: CALL, screen: 1, pointer: true }, { ports })
  assert.equal(pulled.content.length, 2)
  assert.doesNotMatch(pulled.content[0].text, /no ring was drawn/u)
  assert.notDeepEqual(pulled.content[1].ref, refs.get(1))

  // Turn 2: User pauses sharing; blind note strips "Secret Invoice #9981" and locks timeline tools.
  await pump(device.blind(1, 6000, 'paused'))
  await pump(device.speechStart(6500))
  await pump(device.speechEnd(7500))

  const turn2 = handed[1].entry
  assert.equal(turn2.contents.length, 0)
  assert.doesNotMatch(turn2.text, /Secret Invoice/u)
  assert.deepEqual(await history.run({ timeline: CALL }, { ports }), { content: [{ kind: 'text', text: BLIND_TIMELINE }] })
  assert.deepEqual(await picture.run({ timeline: CALL, screen: 1 }, { ports }), { content: [{ kind: 'text', text: BLIND_TIMELINE }] })

  // Turn 3a: Sharing resumes on the same screen; the user's next spoken turn unlocks the timeline without re-uploading screen #1's archived view.
  const archivedRef = pulled.content[1].ref
  await pump(device.frame(1, 8500, screen2))
  await pump(device.speechStart(9000))
  await pump(device.speechEnd(9800))
  const afterSameScreenResume = await picture.run({ timeline: CALL, screen: 1, pointer: true }, { ports })
  assert.equal(afterSameScreenResume.content[1].kind, 'image')
  assert.deepEqual(afterSameScreenResume.content[1].ref, archivedRef)

  // Turn 3b: Pausing again locks the timeline, and resuming on a new screen unlocks immediately on `keep`.
  await pump(device.blind(1, 10500, 'paused'))
  await pump(device.speechStart(10800))
  await pump(device.speechEnd(11500))
  assert.deepEqual(await picture.run({ timeline: CALL, screen: 1 }, { ports }), { content: [{ kind: 'text', text: BLIND_TIMELINE }] })
  const screen3 = png(1280, 800, pixels(1280, 800, 23, false))
  await pump(device.frame(1, 12000, screen3))
  const afterNewScreenResume = await picture.run({ timeline: CALL, screen: 3 }, { ports })
  assert.equal(afterNewScreenResume.content[1].kind, 'image')
})

test('SKILL.md names the exact timeline micro-index and historical pointer phrases the kernel emits', () => {
  const skill = readFileSync(join(root, 'plugin', 'skills', 'shared-window', 'SKILL.md'), 'utf8')
  assert.doesNotMatch(skill, /earlier on timeline/u)
  assert.match(skill, /timeline screens not attached above/u)
  assert.match(skill, /earlier pointer on screen/u)
})
