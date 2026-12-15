// Pushes one recorded clip through the WebAssembly kernel one event at a time, as the plugin's worker does,
// and holds what it answers against the native build. Exit 0 when they agree.
// usage: node scripts/device-check.mjs
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const work = mkdtempSync(join(tmpdir(), 'screen-device-'))
const run = (command, args) => execFileSync(command, args, { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] })

run('node', ['scripts/make-clip.mjs', join(work, 'clip')])
run('cargo', ['build', '--release', '-p', 'screen-kernel-wasm', '--target', 'wasm32-unknown-unknown'])
run('wasm-bindgen', [
  '--target',
  'nodejs',
  '--out-dir',
  join(work, 'wasm'),
  'target/wasm32-unknown-unknown/release/screen_kernel_wasm.wasm',
])
run('cargo', ['build', '--release', '-p', 'screen-eval'])

const { Device } = await import(join(work, 'wasm', 'screen_kernel_wasm.js'))
const trace = readFileSync(join(work, 'clip', 'trace.txt'), 'utf8')
const frame = name => readFileSync(join(work, 'clip', 'frames', `${name}.png`))

/** The clip pushed through the device, event by event, as the worker of the page pushes it. */
function throughDevice(preset) {
  const device = new Device(preset)
  const said = []
  for (const line of trace.split('\n')) {
    const words = line.trim().split(' ')
    if (words[0] === '' || line.startsWith('#')) continue
    const [what, ...rest] = words
    const effects =
      what === 'open'
        ? device.opened(Number(rest[0]), rest.slice(1).join(' '))
        : what === 'close'
          ? device.closed(Number(rest[0]))
          : what === 'frame'
            ? device.frame(Number(rest[0]), Number(rest[1]), frame(rest[2]))
            : what === 'blind'
              ? device.blind(Number(rest[0]), Number(rest[1]), rest[2])
              : what === 'pointer'
                ? device.pointer(
                    Number(rest[0]),
                    Number(rest[1]),
                    rest[2] === '-' ? -1 : Number(rest[2]),
                    rest[2] === '-' ? -1 : Number(rest[3]),
                  )
                : what === 'watch'
                  ? device.watch(Number(rest[0]), Number(rest[1]), Number(rest[3]))
                  : what === 'unwatch'
                    ? device.unwatch(Number(rest[0]))
                    : what === 'speech-start'
                      ? device.speechStart(Number(rest[0]))
                      : what === 'speech-end'
                        ? device.speechEnd(Number(rest[0]))
                        : []
    for (const effect of effects) {
      if (effect.kind === 'keep') said.push(`keep ${effect.screen} ${effect.picture.length}`)
      if (effect.kind === 'entry')
        said.push(
          `entry ${effect.from} ${effect.to} ${effect.level} blind=${String(effect.blind)} pictures=${effect.pictures.length} views=${effect.views.length}`,
        )
      if (effect.kind === 'watch-hit') said.push(`watch-hit ${effect.watch} ${effect.screen ?? '-'} ${effect.at}`)
      if (effect.kind === 'watch-gone') said.push(`watch-gone ${effect.watch} ${effect.why}`)
    }
  }
  return said
}

/** The same clip through the native build: the lines of its writing that say what was kept and shown. */
function throughNative(preset) {
  const written = execFileSync(
    join(root, 'target', 'release', 'screen-eval'),
    ['replay-digests', join(work, 'clip')],
    { encoding: 'utf8' },
  )
  const said = []
  let takes = false
  for (const line of written.split('\n')) {
    if (line.startsWith('# ')) {
      takes = line.startsWith(`# ${preset}:`)
      continue
    }
    if (!takes) continue
    const keep = /^keep stream=(\d+) shot=(\d+) .* bytes=(\d+) /u.exec(line)
    if (keep !== null) said.push(`keep ${keep[2]} ${keep[3]}`)
    const entry = /^entry from=(\d+) to=(\d+) row=(\w+) level=(\w+) pictures=(\d+) views=(\d+)/u.exec(line)
    if (entry !== null)
      said.push(
        `entry ${entry[1]} ${entry[2]} ${entry[4].toLowerCase()} blind=${String(entry[3] === 'AllBlind')} pictures=${entry[5]} views=${entry[6]}`,
      )
    const hit = /^watch-hit id=(\d+) stream=\d+ shot=(\S+) at=(\d+)/u.exec(line)
    if (hit !== null) said.push(`watch-hit ${hit[1]} ${hit[2]} ${hit[3]}`)
    const over = /^watch-gone id=(\d+) why=(\w+)/u.exec(line)
    if (over !== null) said.push(`watch-gone ${over[1]} ${over[2].toLowerCase()}`)
  }
  return said
}

let differing = 0
for (const preset of ['lean', 'full', 'prime']) {
  const wasm = throughDevice(preset)
  const native = throughNative(preset)
  for (let at = 0; at < Math.max(wasm.length, native.length); at += 1) {
    if (wasm[at] !== native[at]) {
      console.error(`${preset} line ${at}: device ${wasm[at] ?? '(nothing)'}, native ${native[at] ?? '(nothing)'}`)
      differing += 1
    }
  }
  console.log(`${preset}: device said ${wasm.length} things, native said ${native.length}`)
}
rmSync(work, { recursive: true, force: true })
process.exit(differing === 0 ? 0 : 1)
