// Records many scenarios of one arena in one go: the arena is served once for all of them, instead of started and
// stopped for each. The renderer is the same one the Rust side runs, and it writes the same `recording` directory.
// usage: node eval/record-all.mjs <bench dir> <arena> [scenario...]
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const here = import.meta.dirname
const [bench, arena, ...only] = process.argv.slice(2)
if (bench === undefined || arena === undefined) throw new Error('usage: record-all.mjs <bench dir> <arena> [scenario...]')
const at = join(here, 'arenas', arena)
const about = JSON.parse(readFileSync(join(at, 'arena.json'), 'utf8'))
const work = join(here, 'work', arena)

/** The scenarios of this arena, in order: those named, else every one whose about says this arena. */
const scenarios = (
  only.length > 0
    ? only
    : readdirSync(join(here, 'scenarios')).filter(name => {
        const file = join(here, 'scenarios', name, 'about.json')
        return existsSync(file) && JSON.parse(readFileSync(file, 'utf8')).arena === arena
      })
).sort()

if (about.prepare !== undefined && about.prepare !== null) {
  const made = spawnSync('node', [join(at, about.prepare), work, join(at, 'site')], { encoding: 'utf8' })
  if (made.status !== 0) throw new Error(`prepare: ${made.stdout}${made.stderr}`.slice(0, 400))
  console.log(`准备好了 ${arena}`)
}

let server
if (about.serve !== undefined && about.serve !== null) {
  const port = String(about.serve.port)
  server = spawn('node', [join(here, 'render', 'serve.mjs'), '--root', join(at, about.serve.root), '--port', port], {
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  for (let turn = 0; turn < 60; turn += 1) {
    const got = await fetch(`http://127.0.0.1:${port}/`).catch(() => undefined)
    if (got !== undefined) break
    await new Promise(done => setTimeout(done, 500))
  }
  console.log(`台子起在 ${port}`)
}

let done = 0
let already = 0
try {
  for (const name of scenarios) {
    const out = join(bench, name, 'recording')
    if (existsSync(join(out, 'manifest.json'))) {
      already += 1
      continue
    }
    const started = Date.now()
    const made = spawnSync(
      'node',
      [join(here, 'render', 'render.mjs'), '--scenario', join(here, 'scenarios', name), '--base-url', about.base_url, '--image', about.image ?? '', '--out', out],
      { encoding: 'utf8' },
    )
    if (made.status !== 0) {
      console.log(`${name}：没录成 — ${`${made.stdout}${made.stderr}`.trim().split('\n').slice(-2).join(' ').slice(0, 200)}`)
      continue
    }
    done += 1
    console.log(`${name}：${((Date.now() - started) / 1000).toFixed(1)} 秒`)
  }
} finally {
  if (server !== undefined) {
    server.kill()
  }
}
console.log(`录了 ${String(done)} 个，已有 ${String(already)} 个，共 ${String(scenarios.length)} 个`)
