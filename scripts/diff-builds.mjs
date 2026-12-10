// Runs the same frames through the native build and the WebAssembly build of the kernel and compares what
// each answers, line by line. Exit 0 when every line is the same; 1 when any differs.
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
const native = run(join(root, 'target/release/screen-eval'), ['picture-digests', ...frames]).toString()
const kernel = createRequire(import.meta.url)(join(work, 'wasm', 'screen_kernel_wasm.js'))
const wasm = frames.map(frame => kernel.pictureDigests(readFileSync(frame))).join('')

const [left, right] = [native.split('\n'), wasm.split('\n')]
const differing = left.flatMap((line, at) => (line === right[at] ? [] : [`native ${line}\n  wasm ${right[at]}`]))
console.log(`frames ${frames.length}, lines ${left.length - 1}, differing ${differing.length}`)
for (const each of differing.slice(0, 20)) console.log(each)
if (left.length !== right.length) console.log(`native answered ${left.length} lines, wasm ${right.length}`)
if (keep < 0) rmSync(work, { recursive: true, force: true })
process.exit(differing.length === 0 && left.length === right.length ? 0 : 1)
