// Puts the plugin package together: compiles the kernel to WebAssembly and lays it beside the page's worker.
// Everything the package needs is inside plugin/ when this is done; nothing outside it is published.
// usage: node scripts/build-plugin.mjs [--out <dir>]
import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const at = process.argv.indexOf('--out')
const out = at >= 0 ? resolve(process.argv[at + 1]) : join(root, 'plugin')
const run = (command, args) =>
  execFileSync(command, args, { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] })

run('cargo', ['build', '--release', '-p', 'screen-kernel-wasm', '--target', 'wasm32-unknown-unknown'])
const wasm = join(root, 'target', 'wasm', 'plugin')
rmSync(wasm, { recursive: true, force: true })
run('wasm-bindgen', [
  '--target',
  'web',
  '--no-typescript',
  '--out-dir',
  wasm,
  '--out-name',
  'kernel',
  'target/wasm32-unknown-unknown/release/screen_kernel_wasm.wasm',
])

mkdirSync(join(out, 'client'), { recursive: true })
if (out !== join(root, 'plugin')) {
  for (const name of ['plugin.json']) copyFileSync(join(root, 'plugin', name), join(out, name))
  for (const part of ['client', 'server']) {
    mkdirSync(join(out, part), { recursive: true })
    for (const name of readdirSync(join(root, 'plugin', part)))
      if (!name.endsWith('.test.mjs')) copyFileSync(join(root, 'plugin', part, name), join(out, part, name))
  }
  cpSync(join(root, 'plugin', 'skills'), join(out, 'skills'), { recursive: true })
}
for (const name of ['kernel.js', 'kernel_bg.wasm'])
  copyFileSync(join(wasm, name), join(out, 'client', name === 'kernel_bg.wasm' ? 'kernel.wasm' : name))

// wasm-bindgen's loader looks for its own file name; the package calls it kernel.wasm.
const loader = join(out, 'client', 'kernel.js')
writeFileSync(loader, readFileSync(loader, 'utf8').replaceAll('kernel_bg.wasm', 'kernel.wasm'))

const manifest = JSON.parse(readFileSync(join(out, 'plugin.json'), 'utf8'))
const files = readdirSync(join(out, 'client'))
console.log(`${manifest.name}: client ${files.join(', ')}`)
