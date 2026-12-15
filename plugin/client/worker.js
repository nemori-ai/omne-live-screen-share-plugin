// The kernel, in a thread of its own. The page sends it what the device saw; it sends back what to keep and
// what to show. The WebAssembly is compiled here, from a file of this package: a worker made from a blob
// cannot, and the address is relative to this file.
let device
let ready

async function started(preset) {
  const wasm = await import('./kernel.js')
  await wasm.default(new URL('./kernel.wasm', import.meta.url))
  device = new wasm.Device(preset ?? 'lean')
}

self.onmessage = async message => {
  const { id, what, args } = message.data ?? {}
  try {
    if (what === 'start') {
      ready ??= started(args?.preset)
      await ready
      self.postMessage({ id, effects: [] })
      return
    }
    await ready
    const effects = device[what](...(args ?? []))
    // The pictures are transferred, not copied: their bytes are the largest thing that crosses.
    const bytes = []
    for (const effect of effects) {
      if (effect.picture instanceof Uint8Array) bytes.push(effect.picture.buffer)
      for (const one of effect.pictures ?? [])
        if (one.picture instanceof Uint8Array) bytes.push(one.picture.buffer)
      for (const one of effect.views ?? [])
        if (one.picture instanceof Uint8Array) bytes.push(one.picture.buffer)
    }
    self.postMessage({ id, effects }, bytes)
  } catch (failure) {
    self.postMessage({ id, failed: String(failure) })
  }
}
