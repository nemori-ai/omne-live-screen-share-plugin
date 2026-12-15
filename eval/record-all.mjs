// Records many scenarios of one arena in one go: the arena is served once for all of them, instead of started and
// stopped for each. The renderer is the same one the Rust side runs, and it writes the same `recording` directory.
// usage: node eval/record-all.mjs <bench dir> <arena> [scenario...]
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { connect } from 'node:net'
import { join } from 'node:path'

const here = import.meta.dirname
const rawArgs = process.argv.slice(2)
let scenariosDir = join(here, 'scenarios')
const positional = []
for (let i = 0; i < rawArgs.length; i += 1) {
  if (rawArgs[i] === '--scenarios') {
    scenariosDir = rawArgs[i + 1].startsWith('/') ? rawArgs[i + 1] : join(here, rawArgs[i + 1])
    i += 1
  } else {
    positional.push(rawArgs[i])
  }
}
const [bench, arena, ...only] = positional
if (bench === undefined || arena === undefined) throw new Error('usage: record-all.mjs [--scenarios <dir>] <bench dir> <arena> [scenario...]')
const at = join(here, 'arenas', arena)
const about = JSON.parse(readFileSync(join(at, 'arena.json'), 'utf8'))
const work = join(here, 'work', arena)

/** The scenarios of this arena, in order: those named, else every one whose about says this arena. */
const scenarios = (
  only.length > 0
    ? only
    : readdirSync(scenariosDir).filter(name => {
        const file = join(scenariosDir, name, 'about.json')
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
  // An arena whose pages are a Collabora needs its documents handed over WOPI, or its canvas never appears.
  const wopi = (about.serve.wopi ?? []).map(name => join(work, name))
  const args = [join(here, 'render', 'serve.mjs'), '--root', join(at, about.serve.root), '--port', port]
  if (wopi.length > 0) args.push('--wopi', ...wopi)
  server = spawn('node', args, {
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  for (let turn = 0; turn < 60; turn += 1) {
    const got = await fetch(`http://127.0.0.1:${port}/`).catch(() => undefined)
    if (got !== undefined) break
    await new Promise(done => setTimeout(done, 500))
  }
  if (wopi.length > 0) {
    let served
    for (let turn = 0; turn < 20; turn += 1) {
      served = await fetch(`http://127.0.0.1:${port}/wopi/files/0`)
        .then(got => got.status)
        .catch(() => undefined)
      if (served === 200) break
      await new Promise(done => setTimeout(done, 500))
    }
    if (served !== 200) {
      server.kill()
      throw new Error(`文档没有交出去：/wopi/files/0 答 ${String(served ?? '不通')}，要的是 200`)
    }
  }
  console.log(`台子起在 ${port}${wopi.length > 0 ? `，交出 ${String(wopi.length)} 份文档` : ''}`)
}

// A container of this arena can die between one day's recording and the next (ours was killed with 137 overnight),
// and then every scenario fails one by one on a page that never fills. The page server is no answer to that: it
// answers while the container is gone. What a container is, from here, is the ports it publishes, so ask those.
const listening = port =>
  new Promise(answer => {
    const socket = connect({ port, host: '127.0.0.1' })
    const settle = yes => {
      socket.destroy()
      answer(yes)
    }
    socket.setTimeout(2000)
    socket.on('connect', () => settle(true))
    socket.on('timeout', () => settle(false))
    socket.on('error', () => settle(false))
  })

for (const published of about.ports ?? []) {
  const port = Number(String(published).split(':')[0])
  let up = false
  for (let turn = 0; turn < 20 && !up; turn += 1) {
    up = await listening(port)
    if (!up) await new Promise(done => setTimeout(done, 1000))
  }
  if (!up) {
    if (server !== undefined) server.kill()
    throw new Error(
      `台子 ${arena} 没有起来：端口 ${String(port)} 上没有人听。容器 ${about.container} 在不在？` +
        ` \`docker start ${about.container}\``,
    )
  }
  console.log(`台子 ${arena} 在：端口 ${String(port)} 听着`)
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
      [join(here, 'render', 'render.mjs'), '--scenario', join(scenariosDir, name), '--base-url', about.base_url, '--image', about.image ?? '', '--out', out],
      { encoding: 'utf8' },
    )
    if (made.status !== 0) {
      console.log(`${name}：没录成 — ${`${made.stdout}${made.stderr}`.trim().split('\n').slice(-2).join(' ').slice(0, 200)}`)
      continue
    }
    for (const line of made.stdout.split('\n').filter(each => each.startsWith('BOX_TRUTH '))) console.log(line)
    done += 1
    console.log(`${name}：${((Date.now() - started) / 1000).toFixed(1)} 秒`)
  }
} finally {
  if (server !== undefined) {
    server.kill()
  }
}
console.log(`录了 ${String(done)} 个，已有 ${String(already)} 个，共 ${String(scenarios.length)} 个`)
