// Scores where each answer points against the boxes the pages were rendered with.
// usage: node score.mjs, from eval/pointing
import { readFileSync, readdirSync } from 'node:fs'

const truth = JSON.parse(readFileSync('truth.json', 'utf8'))
const { W, H, COLS, ROWS } = truth
const pages = new Map(truth.pages.map(page => [page.name, page]))
const centre = box => [box.x + box.w / 2, box.y + box.h / 2]
const TOLERANCE = 6

function parsed(text) {
  const found = /\{[^{}]*\}/u.exec(text)
  if (found === null) return null
  try {
    return JSON.parse(found[0])
  } catch {
    return null
  }
}

function pointOf(row, page) {
  const answer = parsed(row.text ?? '')
  if (answer === null) return null
  if (row.way === 'coords') {
    const [x, y] = [Number(answer.x), Number(answer.y)]
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    // An answer over 1 was given in pixels; it is read as pixels and counted apart.
    return x > 1 || y > 1 ? { at: [x, y], pixels: true } : { at: [x * W, y * H], pixels: false }
  }
  if (row.way === 'pixels') {
    const [x, y] = [Number(answer.x), Number(answer.y)]
    return Number.isFinite(x) && Number.isFinite(y) ? { at: [x, y], pixels: true } : null
  }
  if (row.way === 'grid') {
    const cell = /^([A-P])(\d{1,2})$/u.exec(String(answer.cell ?? '').trim().toUpperCase())
    if (cell === null) return null
    return { at: [((cell[1].charCodeAt(0) - 65 + 0.5) * W) / COLS, ((Number(cell[2]) - 0.5) * H) / ROWS], pixels: false }
  }
  const box = page.boxes[Number(answer.mark) - 1]
  return box === undefined ? null : { at: centre(box), pixels: false }
}

const median = values => (values.length === 0 ? NaN : values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)])
const table = {}
for (const file of readdirSync('answers')) {
  const model = file.slice(0, -6)
  const rows = new Map()
  for (const line of readFileSync(`answers/${file}`, 'utf8').split('\n').filter(Boolean)) {
    const row = JSON.parse(line)
    const key = `${row.page}|${row.target}|${row.way}`
    if (!row.error || !rows.has(key)) rows.set(key, row)
  }
  for (const row of rows.values()) {
    const page = pages.get(row.page)
    const box = page.boxes.find(each => each.id === row.target)
    const ways = (table[model] ??= {})
    const cell = (ways[row.way] ??= { n: 0, inside: 0, nearest: 0, unread: 0, failed: 0, pixels: 0, off: [], cost: 0 })
    cell.n += 1
    cell.cost += row.cost ?? 0
    if (row.error) {
      cell.failed += 1
      continue
    }
    const found = pointOf(row, page)
    if (found === null) {
      cell.unread += 1
      continue
    }
    const [x, y] = found.at
    if (found.pixels) cell.pixels += 1
    const within =
      x >= box.x - TOLERANCE && x <= box.x + box.w + TOLERANCE && y >= box.y - TOLERANCE && y <= box.y + box.h + TOLERANCE
    if (within) cell.inside += 1
    const away = each => Math.hypot(Math.max(each.x - x, 0, x - each.x - each.w), Math.max(each.y - y, 0, y - each.y - each.h))
    const [closest] = page.boxes.toSorted((a, b) => away(a) - away(b))
    if (closest.id === box.id) cell.nearest += 1
    const [cx, cy] = centre(box)
    cell.off.push(Math.hypot(cx - x, cy - y))
  }
}

const share = (count, of) => `${Math.round((100 * count) / of)}%`
console.log('model | way | n | inside the target | nearest is the target | median px off | in pixels | unread | failed | $')
let total = 0
for (const [model, ways] of Object.entries(table).sort())
  for (const way of ['coords', 'pixels', 'grid', 'marks']) {
    const cell = ways[way]
    if (cell === undefined) continue
    total += cell.cost
    console.log(
      [model, way, cell.n, share(cell.inside, cell.n), share(cell.nearest, cell.n), Math.round(median(cell.off)), cell.pixels, cell.unread, cell.failed, cell.cost.toFixed(2)].join(' | '),
    )
  }
console.log(`total $${total.toFixed(2)}`)
