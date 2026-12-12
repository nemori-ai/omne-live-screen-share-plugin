// How many pixels a picture is, read from its own first bytes. The kernel scales and encodes a screen; this reads
// the size it came out at instead of working it out a second time, so the two can never disagree.

const at16 = (bytes, at) => (bytes[at] << 8) | bytes[at + 1]
const text = (bytes, at, long) => String.fromCharCode(...bytes.subarray(at, at + long))
// The frame headers of a JPEG that carry its size: every start-of-frame but the three that are not one.
const frame = marker => marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc

function jpeg(bytes) {
  let at = 2
  while (at + 9 < bytes.length) {
    if (bytes[at] !== 0xff) return undefined
    const marker = bytes[at + 1]
    if (frame(marker)) return { width: at16(bytes, at + 7), height: at16(bytes, at + 5) }
    at += 2 + at16(bytes, at + 2)
  }
  return undefined
}

// A lossless WebP: fourteen bits of width less one, then fourteen of height less one, after one signature byte.
function webp(bytes) {
  if (bytes.length < 25 || text(bytes, 12, 4) !== 'VP8L' || bytes[20] !== 0x2f) return undefined
  const bits = bytes[21] | (bytes[22] << 8) | (bytes[23] << 16) | (bytes[24] << 24)
  return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
}

/** The size of a JPEG or a lossless WebP in pixels; nothing for bytes that are neither or are cut short. */
export function sizeOf(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 4) return undefined
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return jpeg(bytes)
  if (text(bytes, 0, 4) === 'RIFF' && text(bytes, 8, 4) === 'WEBP') return webp(bytes)
  return undefined
}
