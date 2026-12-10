// Screens for the checks: rows of small marks like words on paper or ink, drawn from a fixed sequence, as PNG.
import { deflateSync } from 'node:zlib'

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = bytes => {
  let c = 0xffffffff
  for (const byte of bytes) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const head = Buffer.alloc(4)
  head.writeUInt32BE(data.length)
  const tail = Buffer.alloc(4)
  tail.writeUInt32BE(crc(body))
  return Buffer.concat([head, body, tail])
}
export function png(width, height, rgba) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 6, 0, 0, 0], 8)
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y += 1)
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/** A linear congruential sequence: the same numbers on every machine. */
function sequence(seed) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state >>> 8
  }
}

/** A screen: a paper or ink background, rows of small marks like words, a block of colour like a picture. */
export function pixels(width, height, seed, dark) {
  const next = sequence(seed)
  const rgba = Buffer.alloc(width * height * 4)
  const [paper, ink] = dark ? [[24, 26, 32], [220, 222, 228]] : [[246, 244, 238], [34, 36, 44]]
  for (let i = 0; i < width * height; i += 1) rgba.set([...paper, 255], i * 4)
  const put = (x, y, colour) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return
    rgba.set([...colour, 255], (y * width + x) * 4)
  }
  for (let row = 24; row < height - 24; row += 22) {
    let x = 32 + (next() % 5) * 16
    while (x < width - 48) {
      const word = 3 + (next() % 9)
      for (let letter = 0; letter < word; letter += 1) {
        const shape = next()
        for (let dy = 0; dy < 11; dy += 1)
          for (let dx = 0; dx < 6; dx += 1) if ((shape >> ((dx + dy * 3) % 23)) & 1) put(x + dx, row + dy, ink)
        x += 8
      }
      x += 10
    }
  }
  const [bx, by] = [Math.floor(width * 0.55), Math.floor(height * 0.2)]
  for (let y = 0; y < Math.floor(height * 0.35); y += 1)
    for (let x = 0; x < Math.floor(width * 0.3); x += 1)
      put(bx + x, by + y, [(x * 255) / (width * 0.3), (y * 255) / (height * 0.35), 140 + (next() % 3)].map(Math.floor))
  return rgba
}

/** The same screen as a PNG. */
export const screen = (width, height, seed, dark) => png(width, height, pixels(width, height, seed, dark))
