// Runs the same frames and the same recorded clip through the native build and the WebAssembly build of the
// kernel and compares what each answers, line by line. Exit 0 when every line is the same; 1 when any differs.
// usage: node scripts/diff-builds.mjs [--keep <dir>]
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const keep = process.argv.indexOf('--keep')
const work = keep >= 0 ? resolve(process.argv[keep + 1]) : mkdtempSync(join(tmpdir(), 'screen-diff-'))
const run = (command, args) => execFileSync(command, args, { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] })

run('node', ['scripts/make-frames.mjs', join(work, 'frames')])
run('node', ['scripts/make-clip.mjs', join(work, 'clip')])
run('cargo', ['build', '--release', '-p', 'screen-eval'])
run('cargo', ['build', '--release', '-p', 'screen-kernel-wasm', '--target', 'wasm32-unknown-unknown'])
run('wasm-bindgen', [
  '--target',
  'nodejs',
  '--out-dir',
  join(work, 'wasm'),
  'target/wasm32-unknown-unknown/release/screen_kernel_wasm.wasm',
])

const frames = readdirSync(join(work, 'frames'))
  .filter(name => name.endsWith('.png'))
  .sort()
  .map(name => join(work, 'frames', name))
const evalBin = join(root, 'target/release/screen-eval')
const kernel = createRequire(import.meta.url)(join(work, 'wasm', 'screen_kernel_wasm.js'))
const replay = new kernel.Replay(readFileSync(join(work, 'clip', 'trace.txt'), 'utf8'))
for (const name of readdirSync(join(work, 'clip', 'frames')))
  replay.frame(name.replace(/\.png$/u, ''), readFileSync(join(work, 'clip', 'frames', name)))
const native =
  run(evalBin, ['picture-digests', ...frames]).toString() +
  run(evalBin, ['replay-digests', join(work, 'clip')]).toString()
const wasm = frames.map(frame => kernel.pictureDigests(readFileSync(frame))).join('') + replay.digests()

const [left, right] = [native.split('\n'), wasm.split('\n')]
const differing = left.flatMap((line, at) => (line === right[at] ? [] : [`native ${line}\n  wasm ${right[at]}`]))
console.log(`frames ${frames.length}, lines ${left.length - 1}, differing ${differing.length}`)
for (const each of differing.slice(0, 20)) console.log(each)
if (left.length !== right.length) console.log(`native answered ${left.length} lines, wasm ${right.length}`)
if (keep < 0) rmSync(work, { recursive: true, force: true })
process.exit(differing.length === 0 && left.length === right.length ? 0 : 1)
