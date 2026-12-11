// Writes a small recorded clip for the check of the two builds: frames as PNG and a trace of events.
// The clip walks every row of both tables: a first screen, chat in front of it, a caret that blinks, the pointer
// resting, a screen that changes during a sentence, a window that cannot be seen, and a second window.
// usage: node scripts/make-clip.mjs <out dir>
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pixels, png } from './lib/screens.mjs'

const [, , out] = process.argv
if (out === undefined) {
  console.error('usage: node scripts/make-clip.mjs <out dir>')
  process.exit(2)
}
mkdirSync(join(out, 'frames'), { recursive: true })

const [W, H] = [1440, 900]
const save = (name, rgba, width = W, height = H) =>
  writeFileSync(join(out, 'frames', `${name}.png`), png(width, height, rgba))
/** The same screen with a caret drawn: a bar two pixels wide, well under a cell of the grid. */
function withCaret(rgba) {
  const next = Buffer.from(rgba)
  for (let y = 300; y < 318; y += 1) for (let x = 400; x < 402; x += 1) next.set([255, 0, 0, 255], (y * W + x) * 4)
  return next
}

const shop = pixels(W, H, 11, false)
const cart = pixels(W, H, 12, false)
const editor = pixels(W, H, 13, true)
save('shop', shop)
save('shop-caret', withCaret(shop))
save('cart', cart)
save('editor', editor)
save('small', pixels(800, 500, 14, false), 800, 500)

const lines = ['# a clip for the check of the two builds', 'open 1 Shop · Headphones']
const frames = (stream, from, to, name) => {
  for (let at = from; at <= to; at += 500) lines.push(`frame ${stream} ${at} ${name}`)
}
const say = (from, to) => lines.push(`speech-start ${from}`, `speech-end ${to}`)

frames(1, 0, 2500, 'shop')
say(1000, 2400) // a screen not shown yet
frames(1, 3000, 5000, 'shop')
say(3200, 4800) // chat in front of a screen already shown
for (let at = 5500, on = true; at <= 8000; at += 500, on = !on) lines.push(`frame 1 ${at} ${on ? 'shop-caret' : 'shop'}`)
lines.push('frame 1 8500 shop-caret')
say(6000, 8600) // a caret blinked
for (let at = 9000; at <= 9800; at += 100) lines.push(`pointer 1 ${at} 2500 7500`)
lines.push('pointer 1 9900 -')
frames(1, 9000, 11000, 'shop-caret')
say(9100, 10800) // the pointer rested
lines.push('speech-start 11200')
frames(1, 11500, 13500, 'cart')
lines.push('speech-end 13600') // the screen changed while the sentence was said
// Two things waited for: one happens while the cart holds still, one is still waiting when its window closes.
lines.push('watch 7 1 still 1000', 'watch 8 1 still 600000')
lines.push('blind 1 14000 paused')
say(14200, 15000) // it cannot be seen
frames(1, 15500, 17000, 'cart')
lines.push('open 2 Editor · notes.txt')
frames(2, 15600, 17100, 'editor')
for (let at = 16000; at <= 16600; at += 100) lines.push(`pointer 2 ${at} 5000 5000`)
lines.push('pointer 2 16700 -')
say(15900, 17000) // two windows
lines.push('close 2', 'open 3 Narrow')
frames(3, 17500, 19000, 'small')
say(17600, 18900)
lines.push('close 1', 'close 3')
say(19500, 20000) // nothing is watched
writeFileSync(join(out, 'trace.txt'), `${lines.join('\n')}\n`)
console.log(`wrote ${lines.length} lines and 5 frames to ${out}`)
