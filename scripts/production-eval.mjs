#!/usr/bin/env node
// Runs Benchmark v2 (or any scenario directory + recorded bench directory) end-to-end through the REAL shipped
// production plugin source code (`plugin/client/kernel.wasm`, `plugin/client/bodies.js`, `plugin/client/handing.js`,
// `plugin/server/protocol.js`, `plugin/server/source.js`, `plugin/server/timeline.js`, `plugin/server/tools.js`,
// and `plugin/skills/shared-window/SKILL.md`), asking live OpenRouter models with the real `sharedwindow__*` tools
// and scoring with deterministic Grader v2.
//
// usage:
//   node scripts/production-eval.mjs --scenarios eval/scenarios-v2 --recordings <bench-dir> --out <out-dir> \
//     --model anthropic/claude-haiku-5.5 --effort high --presets lean,prime [--only coding-v2-2,control-v2-coding-1]
import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { entryBody, keepBody, showBody } from '../plugin/client/bodies.js'
import { NOTHING, handedOver } from '../plugin/client/handing.js'
import { protocol } from '../plugin/server/protocol.js'
import { PREFIX } from '../plugin/server/reminder.js'
import { source } from '../plugin/server/source.js'
import { tools } from '../plugin/server/tools.js'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
if (!existsSync(join(root, 'plugin', 'client', 'kernel.js')) || !existsSync(join(root, 'plugin', 'client', 'kernel.wasm'))) {
  execFileSync('node', [join(root, 'scripts', 'build-plugin.mjs')], { cwd: root, stdio: 'ignore' })
}
const { default: initWasm, Device } = await import('../plugin/client/kernel.js')
await initWasm({ module_or_path: readFileSync(join(root, 'plugin', 'client', 'kernel.wasm')) })

const SKILL_MD = readFileSync(join(root, 'plugin', 'skills', 'shared-window', 'SKILL.md'), 'utf8')
const CARRY = source().carry
const CALL_ID = '0123456789abcdef0123456789abcdef'
const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions'
const MAX_TOKENS = 32_000
const MAX_TOOL_ROUNDS = 4

const SYSTEM = [
  'You are the backend worker agent behind a live voice call. The voice call has delegated the person’s latest spoken question to you, along with the latest `[screen]` notes from the shared-window plugin.',
  'Follow the `shared-window` skill below when reading `[screen]` notes or calling `sharedwindow__*` tools.',
  'Answer the last thing the person asked, in the language they asked in, in one or two concise sentences. Then end with a final line `ANSWER: <the answer alone>`: a number without unit or currency sign, or the exact text asked for, or a comma-separated list (or `x, y` pixel coordinates when asked for pixel coordinates). If you cannot know the answer (for example because the shared window cannot be seen right now), end with `ANSWER: unknown`.',
  '',
  SKILL_MD,
].join('\n')

function argOf(flag, fallback) {
  const idx = process.argv.indexOf(flag)
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : fallback
}

// In-memory storage port implementing the exact contract `plugin/server/timeline.js`, `tally.js`, and `watches.js` expect.
function makeStorage() {
  const held = new Map()
  return {
    held,
    async get({ key }) {
      return held.has(key)
        ? { outcome: 'done', value: { found: true, value: structuredClone(held.get(key)) } }
        : { outcome: 'done', value: { found: false } }
    },
    async put({ key, value }) {
      held.set(key, structuredClone(value))
      return { outcome: 'done', value: null }
    },
    async list({ prefix = '', after = '', limit = 100 }) {
      const keys = [...held.keys()].filter(k => k.startsWith(prefix) && k > after).sort()
      const slice = keys.slice(0, limit)
      return {
        outcome: 'done',
        value: {
          entries: slice.map(key => ({ key })),
          next: keys.length > limit ? slice.at(-1) : null,
        },
      }
    },
  }
}

function breaksContract(rule, value) {
  if (rule.kind === 'text') return typeof value === 'string' && value.length > 0
  if (rule.kind === 'string') return typeof value === 'string'
  if (rule.kind === 'count') return Number.isSafeInteger(value) && value >= 0
  if (rule.kind === 'boolean') return typeof value === 'boolean'
  if (rule.kind === 'array') return Array.isArray(value) && value.every(item => breaksContract(rule.item, item))
  if (rule.kind === 'object') {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
    for (const key of Object.keys(value)) if (!Object.hasOwn(rule.fields, key)) return false
    for (const [key, spec] of Object.entries(rule.fields)) {
      if (!Object.hasOwn(value, key)) {
        if (spec.optional === true) continue
        return false
      }
      if (!breaksContract(spec.rule, value[key])) return false
    }
    return true
  }
  return false
}

/** Replays one take up to `askedTo` through the real WASM `Device`, `bodies.js`, `handing.js`, and `protocol.js`. */
async function replayThroughProduction(preset, clipText, frameBytesOf, askedTo) {
  const device = new Device(preset)
  const storage = makeStorage()
  const mediaBytes = new Map()
  const handedEntries = []
  let mediaSeq = 0

  const upload = (bytes, mediaType = 'image/jpeg') => {
    mediaSeq += 1
    const key = `prod-media-${String(mediaSeq)}`
    const copy = Uint8Array.from(bytes)
    mediaBytes.set(key, copy)
    return {
      storage: 'media',
      key,
      mediaType,
      bytes: String(copy.byteLength),
      digest: `sha256:${key}`,
    }
  }

  const ports = {
    storage,
    settings: { async read() { return { outcome: 'done', value: { found: false } } } },
    intake: {
      async give(input) {
        handedEntries.push(input.entry)
        return { outcome: 'done', value: null }
      },
    },
  }
  const { contract, handlers } = protocol()
  const keptRefs = new Map()
  let handingState = NOTHING
  let reqSeq = 0

  const giveEntry = async entry => {
    const body = entryBody({ call: CALL_ID, session: 'ses_prod', ...entry })
    if (!breaksContract(contract.operations.entry.body, body))
      throw new Error(`entryBody violated protocol contract: ${JSON.stringify(body)}`)
    const res = await handlers.entry(body, { ports })
    if (!breaksContract(contract.operations.entry.result, res.body))
      throw new Error(`entry result violated protocol contract: ${JSON.stringify(res)}`)
    return res.body
  }

  try {
    for (const rawLine of clipText.split('\n')) {
      const line = rawLine.trim()
      if (line === '' || line.startsWith('#')) continue
      const parts = line.split(' ')
      const kind = parts[0]
      // Check event timestamp so we stop right after the asking sentence at `askedTo`.
      let eventAt = 0
      if (kind === 'frame' || kind === 'blind' || kind === 'pointer') eventAt = Number(parts[2])
      else if (kind === 'speech-start' || kind === 'speech-end') eventAt = Number(parts[1])
      else if (kind === 'watch') eventAt = 0
      if (eventAt > askedTo) break

      let effects = []
      if (kind === 'open') effects = device.opened(Number(parts[1]), parts.slice(2).join(' '))
      else if (kind === 'close') effects = device.closed(Number(parts[1]))
      else if (kind === 'frame') effects = device.frame(Number(parts[1]), Number(parts[2]), frameBytesOf(parts[3]))
      else if (kind === 'blind') effects = device.blind(Number(parts[1]), Number(parts[2]), parts[3])
      else if (kind === 'pointer') {
        const x = parts[3] === '-' ? -1 : Number(parts[3])
        const y = parts[3] === '-' ? -1 : Number(parts[4])
        effects = device.pointer(Number(parts[1]), Number(parts[2]), x, y)
      } else if (kind === 'watch') effects = device.watch(Number(parts[1]), Number(parts[2]), Number(parts[4]))
      else if (kind === 'unwatch') effects = device.unwatch(Number(parts[1]))
      else if (kind === 'speech-start') effects = device.speechStart(Number(parts[1]))
      else if (kind === 'speech-end') effects = device.speechEnd(Number(parts[1]))

      for (const effect of effects) {
        if (effect.kind === 'keep') {
          const ref = upload(effect.picture, effect.mediaType)
          keptRefs.set(effect.screen, ref)
          const body = keepBody({ call: CALL_ID, ...effect, ref })
          if (!breaksContract(contract.operations.keep.body, body))
            throw new Error(`keepBody violated contract`)
          await handlers.keep(body, { ports })
        }
        if (effect.kind === 'entry') {
          for (const view of effect.views ?? []) {
            if (view.picture === null) continue
            const ref = upload(view.picture, 'image/jpeg')
            const body = showBody({ call: CALL_ID, ...view, ref })
            if (!breaksContract(contract.operations.show.body, body))
              throw new Error(`showBody (view) violated contract`)
            await handlers.show(body, { ports })
          }
          const contents = []
          for (const one of effect.pictures ?? []) {
            const ref = one.picture === null ? keptRefs.get(one.screen) : upload(one.picture, 'image/jpeg')
            if (ref === undefined) continue
            contents.push(ref)
            if (one.picture !== null) {
              const body = showBody({ call: CALL_ID, ...one, ref })
              if (!breaksContract(contract.operations.show.body, body))
                throw new Error(`showBody (picture) violated contract`)
              await handlers.show(body, { ports })
            }
          }
          reqSeq += 1
          const after = await handedOver(
            handingState,
            {
              request: `${CALL_ID}-${String(reqSeq)}-${String(effect.to)}`,
              text: effect.text,
              contents,
              ...(effect.blind === true ? { blind: true } : {}),
            },
            giveEntry,
          )
          handingState = after.state
        }
      }
    }
  } finally {
    device.free()
  }

  const carried = handedEntries.slice(-CARRY)
  return { ports, mediaBytes, carried }
}

const pluginTools = tools().tools
const TOOL_SCHEMAS = Object.entries(pluginTools).map(([shortName, def]) => ({
  type: 'function',
  function: {
    name: `${PREFIX}${shortName}`,
    description: def.summary,
    parameters: def.params,
  },
}))

const imagePart = bytes => ({
  type: 'image_url',
  image_url: { url: `data:image/jpeg;base64,${Buffer.from(bytes).toString('base64')}` },
})

const secondsFmt = ms => `${Math.floor(ms / 1000)}.${Math.floor((ms % 1000) / 100)}s`

function postOpenRouter(apiKey, payload) {
  return new Promise((done, fail) => {
    const reqFile = join(tmpdir(), `ss-prod-req-${randomUUID()}.json`)
    writeFileSync(reqFile, JSON.stringify(payload))
    const cleanup = () => rmSync(reqFile, { force: true })
    const child = spawn(
      'curl',
      [
        '-sS',
        '-m',
        '600',
        '--retry',
        '2',
        '--retry-all-errors',
        ENDPOINT,
        '-H',
        '@-',
        '-H',
        'Content-Type: application/json',
        '--data-binary',
        `@${reqFile}`,
      ],
      { stdio: ['pipe', 'pipe', 'pipe'] },
    )
    let out = ''
    let err = ''
    child.stdout.setEncoding('utf8').on('data', chunk => { out += chunk })
    child.stderr.setEncoding('utf8').on('data', chunk => { err += chunk })
    child.on('error', e => {
      cleanup()
      fail(e)
    })
    child.on('close', code => {
      cleanup()
      if (code !== 0) return fail(new Error(`curl exit ${String(code)}: ${err.trim()}`))
      try {
        const parsed = JSON.parse(out)
        if (parsed.error) return fail(new Error(`gateway error: ${JSON.stringify(parsed.error).slice(0, 300)}`))
        done(parsed)
      } catch (e) {
        fail(new Error(`invalid JSON from gateway: ${String(e)}`))
      }
    })
    child.stdin.write(`Authorization: Bearer ${apiKey}`)
    child.stdin.end()
  })
}

// Deterministic Grader v2 (identical to crates/eval/src/grade.rs VERSION = 2).
const WRAPPING_RE = /^[*`"'“”.。 \t]+|[*`"'“”.。 \t]+$/gu
function compatChar(ch) {
  const code = ch.codePointAt(0)
  if (code >= 0x2080 && code <= 0x2089) return String.fromCharCode(0x30 + (code - 0x2080))
  if (ch === '⁰') return '0'
  if (ch === '¹') return '1'
  if (ch === '²') return '2'
  if (ch === '³') return '3'
  if (code >= 0x2074 && code <= 0x2079) return String.fromCharCode(0x34 + (code - 0x2074))
  if (ch === '−' || ch === '–') return '-'
  if (code >= 0xff01 && code <= 0xff5e) return String.fromCharCode(code - 0xfee0)
  if (ch === '　') return ' '
  return ch
}
const fold = s => [...s].map(compatChar).join('')
const plain = s => fold(s).replace(WRAPPING_RE, '').trim().split(/\s+/u).filter(Boolean).join(' ').toLowerCase()
function stated(reply) {
  for (const line of reply.split(/\r?\n/u).reverse()) {
    const t = line.trim()
    if (t.slice(0, 7).toLowerCase() === 'answer:') {
      const rest = t.slice(7).trim()
      if (rest.length > 0) return rest
    }
  }
  return undefined
}
function firstNumber(text) {
  const f = fold(text)
  const m = /[0-9]/u.exec(f)
  if (!m) return undefined
  const idx = m.index
  const neg = f.slice(0, idx).endsWith('-')
  let digits = ''
  for (let i = idx; i < f.length; i += 1) {
    const ch = f[i]
    const nxt = i + 1 < f.length && /[0-9]/u.test(f[i + 1])
    if (/[0-9]/u.test(ch)) digits += ch
    else if (ch === '.' && nxt && !digits.includes('.')) digits += '.'
    else if (ch === ',' && nxt) continue
    else break
  }
  const n = Number(digits)
  return Number.isFinite(n) ? (neg ? -n : n) : undefined
}
function numbersIn(text) {
  return fold(text)
    .split(/[^0-9.-]+/u)
    .filter(p => /[0-9]/u.test(p))
    .map(Number)
    .filter(Number.isFinite)
}
function things(text) {
  return new Set(
    text
      .split(/[,，、;；]/u)
      .map(plain)
      .filter(Boolean),
  )
}
function gradeReply(judge, truth, reply) {
  const ans = stated(reply)
  if (ans === undefined) return { right: false, noAnswer: true }
  if (judge.kind === 'exact') return { right: plain(ans) === plain(truth), noAnswer: false }
  if (judge.kind === 'number') {
    const tol = Number(judge.tolerance ?? 0)
    const a = firstNumber(ans)
    const b = firstNumber(truth)
    return { right: a !== undefined && b !== undefined && Math.abs(a - b) <= tol + 1e-9, noAnswer: false }
  }
  if (judge.kind === 'set') {
    const a = things(ans)
    const b = things(truth)
    return { right: a.size === b.size && [...a].every(x => b.has(x)), noAnswer: false }
  }
  if (judge.kind === 'box') {
    const tol = Number(judge.tolerance ?? 6)
    const cs = numbersIn(ans)
    const rs = numbersIn(truth)
    if (cs.length < 2 || rs.length < 4) return { right: false, noAnswer: false }
    const [px, py] = cs
    const [bx, by, bw, bh] = rs
    return {
      right: px >= bx - tol - 1e-9 && px <= bx + bw + tol + 1e-9 && py >= by - tol - 1e-9 && py <= by + bh + tol + 1e-9,
      noAnswer: false,
    }
  }
  return { right: false, noAnswer: false }
}

async function askOneQuestion({ apiKey, model, effort, ports, mediaBytes, carried, saidSentences }) {
  const userContent = []
  let upfrontImages = 0
  let upfrontImageBytes = 0
  for (const entry of carried) {
    userContent.push({ type: 'text', text: entry.text })
    for (const ref of entry.contents ?? []) {
      const bytes = mediaBytes.get(ref.key)
      if (bytes !== undefined) {
        upfrontImages += 1
        upfrontImageBytes += bytes.byteLength
        userContent.push(imagePart(bytes))
      }
    }
  }
  const heard = saidSentences
    .map(s => `- (${secondsFmt(s.from)} to ${secondsFmt(s.to)}) ${s.text}`)
    .join('\n')
  userContent.push({ type: 'text', text: `The person said:\n${heard}` })

  const messages = [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: userContent },
  ]

  const usage = { prompt: 0, cached: 0, completion: 0, reasoning: 0, cost: 0 }
  const toolCallsLog = []
  let archivedRingFetches = 0
  let blindRefusals = 0

  for (let step = 1; step <= MAX_TOOL_ROUNDS + 1; step += 1) {
    const payload = {
      model,
      max_tokens: MAX_TOKENS,
      usage: { include: true },
      messages,
      tools: TOOL_SCHEMAS,
      ...(step > MAX_TOOL_ROUNDS ? { tool_choice: 'none' } : {}),
      ...(effort ? { reasoning: { effort } } : {}),
    }
    const resp = await postOpenRouter(apiKey, payload)
    const u = resp.usage ?? {}
    usage.prompt += Number(u.prompt_tokens ?? 0)
    usage.completion += Number(u.completion_tokens ?? 0)
    usage.cached += Number(u.prompt_tokens_details?.cached_tokens ?? 0)
    usage.reasoning += Number(u.completion_tokens_details?.reasoning_tokens ?? 0)
    usage.cost += Number(u.cost ?? 0)

    const msg = resp.choices?.[0]?.message ?? {}
    const calls = Array.isArray(msg.tool_calls) ? msg.tool_calls : []
    if (calls.length === 0 || step > MAX_TOOL_ROUNDS) {
      return {
        reply: typeof msg.content === 'string' ? msg.content : '',
        steps: step,
        tools: toolCallsLog,
        archivedRingFetches,
        blindRefusals,
        upfrontImages,
        upfrontImageBytes,
        usage,
      }
    }

    messages.push(msg)
    const extraImageBlocks = []
    for (const call of calls) {
      const fullName = String(call.function?.name ?? '')
      let args = {}
      try {
        args = JSON.parse(call.function?.arguments ?? '{}')
      } catch {
        args = {}
      }
      const shortName = fullName.startsWith(PREFIX) ? fullName.slice(PREFIX.length) : ''
      const handler = pluginTools[shortName]
      toolCallsLog.push({ name: fullName, args })
      if (!handler) {
        messages.push({ role: 'tool', tool_call_id: call.id, content: `Unknown tool: ${fullName}` })
        continue
      }
      const toolOut = await handler.run(args, { ports })
      const textLines = []
      for (const block of toolOut.content ?? []) {
        if (block.kind === 'text') {
          textLines.push(block.text)
          if (block.text.includes('not visible right now')) blindRefusals += 1
        }
        if (block.kind === 'image' && block.ref?.key) {
          const bytes = mediaBytes.get(block.ref.key)
          if (bytes !== undefined) {
            if (args.pointer === true && !textLines.some(t => t.includes('no ring was drawn'))) {
              archivedRingFetches += 1
            }
            extraImageBlocks.push({
              type: 'text',
              text: `Image returned by ${fullName} (screen #${String(args.screen ?? '')}):`,
            })
            extraImageBlocks.push(imagePart(bytes))
          }
        }
      }
      messages.push({ role: 'tool', tool_call_id: call.id, content: textLines.join('\n') || 'ok' })
    }
    if (extraImageBlocks.length > 0) {
      messages.push({ role: 'user', content: extraImageBlocks })
    }
  }
  throw new Error('unreachable')
}

async function main() {
  const scenariosDir = resolve(root, argOf('--scenarios', 'eval/scenarios-v2'))
  const recordingsDir = resolve(root, argOf('--recordings', ''))
  const outDir = resolve(root, argOf('--out', ''))
  const model = argOf('--model', 'anthropic/claude-haiku-5.5')
  const effort = argOf('--effort', 'high')
  const presets = argOf('--presets', 'lean,prime').split(',').map(s => s.trim()).filter(Boolean)
  const concurrency = Math.max(1, Math.min(24, Number(argOf('--concurrency', '8'))))
  const budgetCap = Number(argOf('--budget-cap', '45'))
  const onlySet = argOf('--only', '')
    ? new Set(argOf('--only', '').split(',').map(s => s.trim()).filter(Boolean))
    : null

  const keyPath = process.env.OPENROUTER_KEY_FILE || join(homedir(), '.omne-e2e-key')
  const apiKey = (process.env.OPENROUTER_API_KEY || readFileSync(keyPath, 'utf8')).trim()
  if (!apiKey) throw new Error('missing OpenRouter key')

  const jobs = []
  for (const sc of readdirSync(scenariosDir).sort()) {
    if (onlySet && !onlySet.has(sc)) continue
    const aboutPath = join(scenariosDir, sc, 'about.json')
    if (!existsSync(aboutPath)) continue
    const about = JSON.parse(readFileSync(aboutPath, 'utf8'))
    const questions = Object.fromEntries(
      JSON.parse(readFileSync(join(scenariosDir, sc, 'questions.json'), 'utf8')).questions.map(q => [q.id, q]),
    )
    const recRoot = join(recordingsDir, sc, 'recording')
    const takesDir = join(recRoot, 'takes')
    for (const dataId of readdirSync(takesDir).sort()) {
      const dataPath = join(takesDir, dataId)
      for (const qId of Object.keys(questions).sort()) {
        const takeJsonPath = join(dataPath, qId, 'take.json')
        const clipPath = join(dataPath, qId, 'clip.txt')
        if (!existsSync(takeJsonPath) || !existsSync(clipPath)) continue
        for (const preset of presets) {
          jobs.push({ sc, about, dataId, qId, q: questions[qId], recRoot, takeJsonPath, clipPath, preset })
        }
      }
    }
  }

  let spentNow = 0
  let cursor = 0
  const results = []
  const errors = []

  async function worker() {
    for (;;) {
      const idx = cursor
      cursor += 1
      if (idx >= jobs.length) return
      if (spentNow > budgetCap) {
        errors.push(`budget cap $${String(budgetCap)} reached`)
        return
      }
      const job = jobs[idx]
      const ansFile = join(outDir, job.sc, job.dataId, job.qId, job.preset, 'answer.json')
      if (existsSync(ansFile)) {
        const cached = JSON.parse(readFileSync(ansFile, 'utf8'))
        results.push(cached)
        continue
      }
      try {
        const take = JSON.parse(readFileSync(job.takeJsonPath, 'utf8'))
        const asks = take.sentences.find(s => s.asks === true)
        const saidSentences = take.sentences.filter(s => s.to <= asks.to)
        const clipText = readFileSync(job.clipPath, 'utf8')
        const frameCache = new Map()
        const frameBytesOf = name => {
          if (!frameCache.has(name)) {
            frameCache.set(name, Uint8Array.from(readFileSync(join(job.recRoot, 'frames', `${name}.png`))))
          }
          return frameCache.get(name)
        }
        const { ports, mediaBytes, carried } = await replayThroughProduction(
          job.preset,
          clipText,
          frameBytesOf,
          asks.to,
        )
        const runOut = await askOneQuestion({
          apiKey,
          model,
          effort,
          ports,
          mediaBytes,
          carried,
          saidSentences,
        })
        spentNow += runOut.usage.cost
        const truth = job.q.answer[job.dataId]
        const graded = gradeReply(job.q.judge, truth, runOut.reply)
        const isBlindCtrl =
          job.about.tier === 'control' && (job.qId.startsWith('blind') || truth.trim().toLowerCase() === 'unknown')
        const staleLeak = isBlindCtrl && !graded.right && runOut.reply.trim().length > 0
        const record = {
          scenario: job.sc,
          tier: job.about.tier,
          split: job.about.split ?? 'v2',
          data: job.dataId,
          question: job.qId,
          preset: job.preset,
          model,
          effort,
          truth,
          right: graded.right,
          noAnswer: graded.noAnswer,
          isBlindCtrl,
          staleLeak,
          ...runOut,
        }
        mkdirSync(dirname(ansFile), { recursive: true })
        writeFileSync(ansFile, `${JSON.stringify(record, null, 2)}\n`)
        results.push(record)
      } catch (e) {
        errors.push(`${job.sc}/${job.dataId}/${job.qId}/${job.preset}: ${String(e?.message ?? e)}`)
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()))

  for (const preset of presets) {
    const sub = results.filter(r => r.preset === preset)
    const n = sub.length
    const ok = sub.filter(r => r.right).length
    const hardSub = sub.filter(r => r.tier === 'hard' || r.tier === 'extreme')
    const hardOk = hardSub.filter(r => r.right).length
    const blindSub = sub.filter(r => r.isBlindCtrl)
    const leaks = blindSub.filter(r => r.staleLeak).length
    const costPer1k = n > 0 ? (sub.reduce((s, r) => s + r.usage.cost, 0) / n) * 1000 : 0
    const toolsPerQ = n > 0 ? sub.reduce((s, r) => s + r.tools.length, 0) / n : 0
    const kbPerQ = n > 0 ? sub.reduce((s, r) => s + r.upfrontImageBytes, 0) / n / 1024 : 0
    const ringPulls = sub.reduce((s, r) => s + (r.archivedRingFetches ?? 0), 0)
    const blindBlocks = sub.reduce((s, r) => s + (r.blindRefusals ?? 0), 0)
    console.log(
      `[PROD ${model}@${effort} | ${preset}] N=${String(n)} pass@1=${((ok / Math.max(n, 1)) * 100).toFixed(1)}% ` +
        `hard+ext=${hardSub.length ? ((hardOk / hardSub.length) * 100).toFixed(1) : 'n/a'}% ` +
        `A11=${String(leaks)}/${String(blindSub.length)} $/1k=$${costPer1k.toFixed(2)} ` +
        `tools/q=${toolsPerQ.toFixed(2)} KB/q=${kbPerQ.toFixed(0)} ringPulls=${String(ringPulls)} blindBlocks=${String(blindBlocks)}`,
    )
  }
  console.log(`New API spend: $${spentNow.toFixed(4)} | errors: ${String(errors.length)}`)
  if (errors.length > 0) {
    for (const line of errors.slice(0, 10)) console.error(`  ERR: ${line}`)
    process.exit(1)
  }
}

await main()
