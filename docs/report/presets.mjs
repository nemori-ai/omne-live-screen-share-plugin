// Compares two settings question by question on every model of the panel, and on all of them together, and
// says where the first stands against the second: equal, better, worse or not told apart.
//
// usage: node docs/report/presets.mjs <setting>:<way> <setting>:<way> [--tiers hard,middle] [--models a,b]
//
// A setting is a file docs/report/presets/<model>/<setting>.json: for every question, how often each way got
// it right of how often it was asked. The difference is taken per question (the share right under one less the
// share right under the other), averaged within a scene, and the scenes are drawn again with replacement:
// questions of one scene are not independent. Together, a scene under one model is one draw. The thresholds
// are the benchmark's: equal when the 90% interval is inside ±3 points, better or worse when the 95% interval is
// clear of zero.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), 'presets')
const MARGIN = 0.03
const DRAWS = 4000

/** A generator of numbers from a seed, so a table printed twice is the same table. */
function seeded(seed) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state ^ (state >>> 15), 2246822507) + 0x9e3779b9) >>> 0
    const mixed = Math.imul(state ^ (state >>> 13), 3266489909) >>> 0
    return ((mixed ^ (mixed >>> 16)) >>> 0) / 4294967296
  }
}

const tierOf = scenario => (scenario.startsWith('control') ? 'control' : scenario.split('-')[1])

/** The share right of each question under a way of a setting of a model, by scene; nothing when it was not run. */
function shares(model, named) {
  const [setting, way] = named.split(':')
  const path = join(root, model, `${setting}.json`)
  if (!existsSync(path)) return undefined
  const by = new Map()
  for (const row of JSON.parse(readFileSync(path, 'utf8'))) {
    const count = row.ways[way]
    if (count === undefined || count[1] === 0) continue
    by.set(`${row.scenario}/${row.question}`, { scenario: row.scenario, share: count[0] / count[1] })
  }
  return by
}

/** The differences of the questions both were asked, of the tiers named, gathered by scene. */
function paired(one, other, tiers) {
  const scenes = new Map()
  let [mine, theirs, questions] = [0, 0, 0]
  for (const [key, here] of one) {
    const there = other.get(key)
    if (there === undefined) continue
    if (tiers.length > 0 && !tiers.includes(tierOf(here.scenario))) continue
    const scene = scenes.get(here.scenario) ?? []
    scene.push(here.share - there.share)
    scenes.set(here.scenario, scene)
    mine += here.share
    theirs += there.share
    questions += 1
  }
  return { clusters: [...scenes.values()], mine, theirs, questions }
}

/** Where the first stands against the second, from the differences gathered by scene. */
function stands({ clusters, mine, theirs, questions }) {
  const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length
  const next = seeded(20261212)
  const drawn = []
  for (let draw = 0; draw < DRAWS; draw += 1)
    drawn.push(mean(clusters.map(() => clusters[Math.floor(next() * clusters.length)]).flat()))
  drawn.sort((a, b) => a - b)
  const at = share => drawn[Math.min(DRAWS - 1, Math.floor(share * DRAWS))]
  const narrow = [at(0.05), at(0.95)]
  const wide = [at(0.025), at(0.975)]
  const verdict =
    narrow[0] >= -MARGIN && narrow[1] <= MARGIN
      ? 'equal'
      : wide[0] > 0
        ? 'better'
        : wide[1] < 0
          ? 'worse'
          : 'not told apart'
  return { one: mine / questions, other: theirs / questions, narrow, wide, verdict, questions, scenes: clusters.length }
}

const argument = name => {
  const at = process.argv.indexOf(name)
  return at < 0 ? [] : process.argv[at + 1].split(',')
}
const [one, other] = process.argv.slice(2)
if (other === undefined || !one.includes(':') || !other.includes(':')) {
  console.error('usage: node docs/report/presets.mjs <setting>:<way> <setting>:<way> [--tiers hard,middle] [--models a,b]')
  process.exitCode = 2
} else {
  const tiers = argument('--tiers')
  const asked = argument('--models')
  const models = (asked.length > 0 ? asked : readdirSync(root).sort()).filter(
    model => shares(model, one) !== undefined && shares(model, other) !== undefined,
  )
  const percent = share => `${(share * 100).toFixed(1)}%`
  const points = share => `${share >= 0 ? '+' : ''}${(share * 100).toFixed(1)}`
  const line = (name, pair) => {
    const said = stands(pair)
    return `| ${name} | ${String(said.scenes)} | ${percent(said.one)} | ${percent(said.other)} | ${points(said.one - said.other)} | [${points(said.narrow[0])}, ${points(said.narrow[1])}] | [${points(said.wide[0])}, ${points(said.wide[1])}] | ${said.verdict} |`
  }
  console.log(`${one} against ${other}${tiers.length > 0 ? `, tiers ${tiers.join(' and ')}` : ''}`)
  console.log('| model | scenes | first | second | points | 90% | 95% | stands |')
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- |')
  const all = { clusters: [], mine: 0, theirs: 0, questions: 0 }
  for (const model of models) {
    const pair = paired(shares(model, one), shares(model, other), tiers)
    if (pair.questions === 0) continue
    console.log(line(model, pair))
    all.clusters.push(...pair.clusters)
    all.mine += pair.mine
    all.theirs += pair.theirs
    all.questions += pair.questions
  }
  if (all.questions > 0) console.log(line('**together**', all))
}
