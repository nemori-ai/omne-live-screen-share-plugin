// Builds this arena's pages from two public sets: the screens of Rico and the scores of UICrit.
// Neither set is held in this repository; the arena fetches them, and this writes only what the page reads.
// usage: node prepare.mjs <work dir> <site dir>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const [, , work, site] = process.argv
if (work === undefined || site === undefined) {
  console.error('usage: node prepare.mjs <work dir> <site dir>')
  process.exit(2)
}

/** The rows of a comma-separated file whose fields may hold commas and newlines inside quotes. */
function rows(text) {
  const out = []
  let row = []
  let field = ''
  let quoted = false
  for (let at = 0; at < text.length; at += 1) {
    const letter = text[at]
    if (quoted) {
      if (letter !== '"') field += letter
      else if (text[at + 1] === '"') {
        field += '"'
        at += 1
      } else quoted = false
    } else if (letter === '"') quoted = true
    else if (letter === ',') {
      row.push(field)
      field = ''
    } else if (letter === '\n') {
      row.push(field)
      out.push(row)
      row = []
      field = ''
    } else if (letter !== '\r') field += letter
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    out.push(row)
  }
  return out
}

const parts = node => {
  const found = []
  const walk = one => {
    if (one === null || typeof one !== 'object') return
    if (typeof one.componentLabel === 'string') found.push(one.componentLabel)
    for (const child of one.children ?? []) walk(child)
  }
  walk(node)
  const many = {}
  for (const what of found) many[what] = (many[what] ?? 0) + 1
  return Object.fromEntries(Object.entries(many).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])))
}

/** The first screens by number that pass the rule below: the first three are the ones the first scenarios use. */
const PICKED = 30

const read = (zip, name) => execFileSync('unzip', ['-p', zip, `semantic_annotations/${name}`], { maxBuffer: 64 << 20 })

function main() {
  const zip = join(work, 'semantic_annotations.zip')
  const [head, ...body] = rows(readFileSync(join(work, 'uicrit_public.csv'), 'utf8'))
  const column = Object.fromEntries(head.map((name, at) => [name, at]))
  const byScreen = new Map()
  for (const row of body) {
    const id = row[column['rico_id']]
    if (id === undefined || id === '') continue
    if (!byScreen.has(id)) byScreen.set(id, [])
    byScreen.get(id).push(
      Object.fromEntries(
        ['task', 'usability_rating', 'design_quality_rating', 'aesthetics_rating', 'learnability', 'efficency'].map(
          name => [name, row[column[name]]],
        ),
      ),
    )
  }
  mkdirSync(join(site, 'screens'), { recursive: true })
  const picked = {}
  for (const id of [...byScreen.keys()].sort((a, b) => Number(a) - Number(b))) {
    if (Object.keys(picked).length === PICKED) break
    if ((byScreen.get(id) ?? []).length < 3) continue
    let counts
    try {
      counts = parts(JSON.parse(read(zip, `${id}.json`).toString('utf8')))
    } catch {
      continue
    }
    if ((counts['Icon'] ?? 0) < 3 || (counts['Text'] ?? 0) < 6) continue
    writeFileSync(join(site, 'screens', `${id}.png`), read(zip, `${id}.png`))
    picked[id] = { ratings: byScreen.get(id).slice(0, 3), counts }
  }
  writeFileSync(join(site, 'screens', 'screens.json'), `${JSON.stringify(picked, null, 2)}\n`)
  console.log(`prepared ${Object.keys(picked).length} screens`)
}

main()
