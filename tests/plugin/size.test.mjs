// The size of a picture is read from its bytes. The headers here are written out by hand, field by field, so the
// test does not take its answer from the code it tests.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sizeOf } from '../../plugin/client/size.js'

const SOI = [0xff, 0xd8]
// An application segment of sixteen bytes, as every JFIF file opens with: the reader has to step over it.
const APP0 = [0xff, 0xe0, 0x00, 0x10, ...'JFIF\0'.split('').map(c => c.charCodeAt(0)), 1, 1, 0, 0, 1, 0, 1, 0, 0]
// A table segment of four bytes: marker C4 is in the range of the frame headers and is not one.
const TABLE = [0xff, 0xc4, 0x00, 0x04, 0x00, 0x00]
const frame = (marker, width, height) => [0xff, marker, 0x00, 0x11, 0x08, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]
const jpeg = (...parts) => Uint8Array.from([...SOI, ...parts.flat(), 0xff, 0xd9])

function webp(width, height) {
  const bits = (width - 1) | ((height - 1) << 14)
  const head = [...'RIFF'].map(c => c.charCodeAt(0))
  const kind = [...'WEBPVP8L'].map(c => c.charCodeAt(0))
  return Uint8Array.from([...head, 0x20, 0, 0, 0, ...kind, 0x14, 0, 0, 0, 0x2f, bits & 255, (bits >> 8) & 255, (bits >> 16) & 255, (bits >> 24) & 255, 0, 0, 0])
}

test('a baseline JPEG says its size, with the segments before the frame stepped over', () => {
  assert.deepEqual(sizeOf(jpeg(APP0, TABLE, frame(0xc0, 1280, 800))), { width: 1280, height: 800 })
})

test('a progressive JPEG says its size too: its frame header is another marker', () => {
  assert.deepEqual(sizeOf(jpeg(APP0, frame(0xc2, 1280, 731))), { width: 1280, height: 731 })
})

test('a tall window is taller than it is wide: width and height are not swapped', () => {
  assert.deepEqual(sizeOf(jpeg(frame(0xc0, 640, 1280))), { width: 640, height: 1280 })
})

test('a lossless WebP says its size', () => {
  assert.deepEqual(sizeOf(webp(1280, 800)), { width: 1280, height: 800 })
  assert.deepEqual(sizeOf(webp(1, 16_384)), { width: 1, height: 16_384 })
})

test('bytes that are no picture, or a picture cut short before its size, say nothing', () => {
  assert.equal(sizeOf(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8])), undefined)
  assert.equal(sizeOf(jpeg(APP0)), undefined)
  assert.equal(sizeOf(jpeg(APP0, frame(0xc0, 1280, 800)).subarray(0, 24)), undefined)
  assert.equal(sizeOf(webp(1280, 800).subarray(0, 22)), undefined)
  assert.equal(sizeOf(undefined), undefined)
  assert.equal(sizeOf([0xff, 0xd8]), undefined)
})
