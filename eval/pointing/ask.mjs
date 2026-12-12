// Asks one model to point at every target of every page in each way, once; answers already there are not asked
// again. usage: node ask.mjs <model>, from eval/pointing, after render.mjs; the key comes from OPENROUTER_API_KEY.
import { appendFileSync, existsSync, readFileSync } from 'node:fs'

const [model] = process.argv.slice(2)
const KEY = process.env.OPENROUTER_API_KEY ?? ''
if (KEY === '' || model === undefined) throw new Error('usage: ask.mjs <model>, with the key in the environment')
const truth = JSON.parse(readFileSync('truth.json', 'utf8'))
const out = `answers/${model.replaceAll('/', '_')}.jsonl`
const lines = existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter(Boolean) : []
const done = new Set(
  lines.map(line => {
    const row = JSON.parse(line)
    return row.error ? '' : `${row.page}|${row.target}|${row.way}`
  }),
)
const HEAD = "This is a picture of a window on a person's screen."
const TAIL = 'Answer with JSON only, nothing else:'
const SAY = {
  coords: said =>
    `${HEAD} The person says: point at ${said}.\n${TAIL} {"x": <how far across, 0 at the left edge to 1 at the right>, "y": <how far down, 0 at the top to 1 at the bottom>} for the centre of that thing.`,
  pixels: said =>
    `${HEAD} The picture is 1280 pixels wide and 800 pixels high. The person says: point at ${said}.\n${TAIL} {"x": <pixels from the left edge>, "y": <pixels from the top edge>} for the centre of that thing.`,
  grid: said =>
    `${HEAD} A grid is laid over it: every cell has its name in its top left corner, columns A to P, rows 1 to 10. The person says: point at ${said}.\n${TAIL} {"cell": "<the name of the cell that holds the centre of that thing>"}.`,
  marks: said =>
    `${HEAD} Every thing that can be pointed at has a numbered pink badge at its top left corner. The person says: point at ${said}.\n${TAIL} {"mark": <the number on that thing's badge>}.`,
}
const SHOT = { coords: 'plain', pixels: 'plain', grid: 'grid', marks: 'marks' }
const jobs = []
for (const page of truth.pages)
  for (const [target, said] of Object.entries(page.targets))
    for (const way of Object.keys(SAY))
      if (!done.has(`${page.name}|${target}|${way}`)) jobs.push({ page: page.name, target, said, way })

async function one(job) {
  const image = readFileSync(`shots/${job.page}-${SHOT[job.way]}.jpg`).toString('base64')
  const content = [
    { type: 'text', text: SAY[job.way](job.said) },
    { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${image}` } },
  ]
  const body = { model, max_tokens: 800, messages: [{ role: 'user', content }] }
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(120_000),
      })
      const json = await res.json()
      const text = json.choices?.[0]?.message?.content
      if (res.ok && typeof text === 'string' && text.trim() !== '')
        return { ...job, text, cost: json.usage?.cost ?? null }
      if (attempt === 2)
        return { ...job, error: `status ${res.status}: ${JSON.stringify(json.error ?? json).slice(0, 160)}` }
    } catch (failure) {
      if (attempt === 2) return { ...job, error: String(failure).slice(0, 160) }
    }
    await new Promise(resolve => setTimeout(resolve, 2000 * (attempt + 1)))
  }
  return { ...job, error: 'no answer' }
}

let next = 0
const worker = async () => {
  for (;;) {
    const job = jobs[next]
    next += 1
    if (job === undefined) return
    appendFileSync(out, `${JSON.stringify(await one(job))}\n`)
  }
}
await Promise.all(Array.from({ length: 8 }, worker))
console.log(`${model}: asked ${jobs.length}`)
