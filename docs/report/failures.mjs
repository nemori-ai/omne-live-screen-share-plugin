// Sorts the questions that were answered wrong with the screen in view, from docs/report/checked.json and the
// scenes themselves. usage: node docs/report/failures.mjs [directory of another model's readings]
//
// A question counts as failed when the best of the ways named got it right in half its tries or fewer; the ways
// default to the three presets, and `--ways a,b` names others. Two things are read off each question: whether its answer is on a screen before the last one of its
// scene, and whether it can only be answered by knowing where the pointer was.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const read = path => JSON.parse(readFileSync(join(root, path), 'utf8'))

const EARLIER = /earlier|first|both|three|two-|then|higher|difference|middle-head/u
const POINTED = /point/u

const cells = new Map()
const failed = []
const at = process.argv.indexOf('--ways')
const WAYS = at < 0 ? ['lean', 'full', 'prime'] : process.argv[at + 1].split(',')
const where = process.argv[2] === undefined || process.argv[2].startsWith('--') ? 'docs/report' : process.argv[2]
const checked = `${where}/checked.json`
for (const row of read(checked)) {
  if (row.refusing || !row.needs_picture || row.scenario.startsWith('control')) continue
  const file = read(`eval/scenarios/${row.scenario}/questions.json`)
  const questions = Array.isArray(file) ? file : file.questions
  const asked = questions.find(each => each.id === row.question)
  const last = Math.max(...questions.map(each => each.screen ?? 1))
  const earlier = (asked.screen ?? 1) < last || EARLIER.test(asked.id)
  const pointed = POINTED.test(asked.id) || /指|pointed/u.test(asked.ask)
  const key = `${earlier ? 'an earlier screen' : 'the screen now'} · ${pointed ? 'by the pointer' : 'said in words'}`
  const cell = cells.get(key) ?? { questions: 0, failed: 0, right: 0, tries: 0 }
  const best = WAYS.map(way => row.ways[way]).filter(count => count !== undefined && count[1] > 0)
  if (best.length === 0) continue
  const [right, tries] = best.reduce((a, b) => (a[0] * b[1] >= b[0] * a[1] ? a : b))
  const fails = right * 2 <= tries
  cells.set(key, {
    questions: cell.questions + 1,
    failed: cell.failed + (fails ? 1 : 0),
    right: cell.right + right,
    tries: cell.tries + tries,
  })
  if (fails) failed.push(`${key} · ${row.scenario}/${row.question} ${String(right)}/${String(tries)}`)
}

console.log('where the answer is · how it is pointed at | questions | failed | right, best way')
for (const [key, cell] of [...cells].sort())
  console.log(
    `${key} | ${String(cell.questions)} | ${String(cell.failed)} | ${String(Math.round((100 * cell.right) / cell.tries))}%`,
  )
console.log('')
for (const line of failed.sort()) console.log(line)
