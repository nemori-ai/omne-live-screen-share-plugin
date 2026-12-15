// Draws the charts of the front page and the report from the tables of docs/report/readings.md, so a number on
// a chart is a number of the report. usage: node docs/media/build-charts.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const report = readFileSync(join(here, '../report/readings.md'), 'utf8')
const v2Path = join(here, '../report/v2-climb-ledger.json')
const v2Ledger = existsSync(v2Path) ? JSON.parse(readFileSync(v2Path, 'utf8')) : undefined

/** The rows of the table under a heading of a report: each a list of cells. */
function table(heading, text = report) {
  const from = text.indexOf(`## ${heading}`)
  if (from < 0) throw new Error(`no heading ${heading}`)
  const lines = text.slice(from).split('\n').slice(1)
  const start = lines.findIndex(line => line.startsWith('|'))
  const rows = []
  for (const line of lines.slice(start)) {
    if (!line.startsWith('|')) break
    rows.push(line.split('|').slice(1, -1).map(cell => cell.trim()))
  }
  return rows.filter(row => !/^-+$/u.test(row[0]))
}
const percent = cell => Number(cell.replace('%', ''))

const ways = Object.fromEntries(table('五种做法').slice(1).map(row => [row[0], row]))
const layers = Object.fromEntries(
  table('三层：全部、按档、按领域').slice(1).map(row => [row[0], row]),
)

// The marks take colours of a palette checked for colour-blind separation on both surfaces, in the order the
// columns stand; "not looking" is the baseline and stays grey.
const THEME = {
  light: {
    ink: '#1f2328',
    soft: '#59636e',
    line: '#d1d9e0',
    blind: '#a3a29b',
    every: '#eb6834',
    lean: '#2a78d6',
    full: '#1baf7a',
    prime: '#6250d6',
    surface: '#ffffff',
    // An ordinal ramp of one hue for the reasoning effort: more effort, further from the surface.
    effort: { default: '#86b6ef', high: '#3987e5', xhigh: '#1c5cab', max: '#0d366b' },
  },
  dark: {
    ink: '#f0f6fc',
    soft: '#9198a1',
    line: '#3d444d',
    blind: '#6f6e69',
    every: '#d95926',
    lean: '#3987e5',
    full: '#199e70',
    prime: '#9085e9',
    surface: '#0d1117',
    effort: { default: '#184f95', high: '#2a78d6', xhigh: '#6da7ec', max: '#cde2fb' },
  },
}
const WORDS = {
  en: {
    blind: 'Not looking',
    every: 'A picture with every sentence',
    lean: 'Lean (default)',
    full: 'Full',
    prime: 'Prime',
    words: 'Words only, pictures on request',
    tiers: ['Easy', 'Middle', 'Hard', 'Small talk (control)'],
    domains: ['Shopping', 'Coding', 'Office', 'Health', 'Design'],
    tierTitle: 'pass@1, by how hard the scene is',
    domainTitle: 'pass@1, by domain',
    costTitle: 'What an answer costs, and its pass@1',
    costX: 'US dollars per 1,000 questions',
    modelTitle: 'pass@1 of the three presets, by the model behind the call',
    hardTitle: 'The hard scenes: pass@1 of the three presets, by the model behind the call',
    modelNote: 'kernel 0.1.0 · high effort (minimax-m4 at max; sonnet-5.5 at default ≈ high) · pass@1',
    note: '470 questions · pass@1, mean of 3 runs · claude-haiku-5.5 · kernel 0.1.0',
    efforts: { default: 'Default (600-tok cap)', high: 'high', xhigh: 'xhigh', max: 'max' },
    effortTitle: 'pass@1 by reasoning effort, under the Lean preset',
    effortPanels: ['All 470 questions', 'Hard scenes'],
    effortNote: 'kernel 0.1.0 · high / xhigh / max uncapped (1 run) · default had 600-tok cap',
    spendTitle: 'What 1,000 questions cost, and pass@1, for each model and effort (Lean)',
    spendX: 'US dollars per 1,000 questions (log scale)',
    pareto: 'Cost–accuracy frontier',
    costTableTitle: 'Cost per 1,000 questions, Lean vs Prime, across all models and efforts',
    costTableX: 'US dollars per 1,000 questions (log scale)',
    costTableCols: ['Lean / Prime ($/1k)', 'pass@1 (Lean / Prime)'],
    costTableNote: 'kernel 0.1.0 · sorted by Lean cost · Prime carries two earlier screens and often saves tool calls',
    v2ParetoTitle: 'Benchmark v2 (240 hard multi-turn / Retina / 2-window questions): before vs after optimization',
    v2ParetoNote: 'r00 baseline → r04 adopted · 4-model panel at high effort · blind leaks 14–18% → 0.0%',
    v2Before: 'r00 (before)',
    v2After: 'r04 (adopted)',
    v2ClimbTitle: 'Scientific hillclimb trajectory and sealed holdout / fresh verification',
    v2ClimbLeft: 'Diag + Tune trajectory (576 evals / round)',
    v2ClimbRight: 'Before (r00) vs After (r04), Prime preset',
    v2ClimbRejected: 'r03 rejected (haiku guardrail)',
    v2ClimbSlices: ['v2 All\n(960)', 'v2 Hard+Ext\n(192)', 'v2 Holdout\n(192, 1/5)', 'v2 Fresh\n(192, 1/1)', 'v1 Holdout\n(1,320)'],
    v2ClimbNote: 'pre-registered TOST + per-model guardrails · Prime cost −29.8%, tools −40.7%',
  },
  zh: {
    blind: '不看',
    every: '每句都带图',
    lean: '省（缺省）',
    full: '准',
    prime: '精',
    words: '只给字，要图自己取',
    tiers: ['易', '中', '难', '闲聊（对照）'],
    domains: ['购物', '编程', '办公', '健康', '设计'],
    tierTitle: 'pass@1，按场景的难度',
    domainTitle: 'pass@1，按领域',
    costTitle: '一次回答花多少，pass@1 多少',
    costX: '每 1000 道题的花费（美元）',
    modelTitle: '三档的 pass@1，按后台用的型号',
    hardTitle: '难档上三档的 pass@1，按后台用的型号',
    modelNote: '内核 0.1.0 · high 档（minimax-m4 用 max；sonnet-5.5 缺省 ≈ high）· pass@1',
    note: '470 道题 · pass@1，三遍的平均 · claude-haiku-5.5 · 内核 0.1.0',
    efforts: { default: '缺省（旧 600 上限）', high: 'high', xhigh: 'xhigh', max: 'max' },
    effortTitle: '各推理档位的 pass@1（省这一档）',
    effortPanels: ['全部 470 道题', '难档'],
    effortNote: '内核 0.1.0 · high / xhigh / max 无截断（1 遍）· 缺省为旧 600 上限',
    spendTitle: '每 1000 道题花多少、pass@1 多少：每个型号的每个推理档位（省）',
    spendX: '每 1000 道题的花费（美元，对数刻度）',
    pareto: '性价比前沿',
    costTableTitle: '每 1000 道题花费对比（省 vs 精），全部型号与推理档位',
    costTableX: '每 1000 道题的花费（美元，对数刻度）',
    costTableCols: ['省 / 精（$/千题）', 'pass@1（省 / 精）'],
    costTableNote: '内核 0.1.0 · 按「省」花费从低到高排 · 「精」多带前两屏常省下工具调用',
    v2ParetoTitle: 'Benchmark v2（240 道高难多轮 / Retina / 双窗考题）：内核与插件优化前后帕累托位移',
    v2ParetoNote: 'r00 基线 → r04 采纳 · 4 型号 high 档 · 盲态泄漏 A11 从 14%–18% 降至 0.0%',
    v2Before: 'r00（优化前）',
    v2After: 'r04（采纳版）',
    v2ClimbTitle: '无作弊爬山轨迹（含被拒轮次 r03）与密封留出集 / 一次性新鲜集检验',
    v2ClimbLeft: '诊断 + 调优集轨迹（每轮 576 次评测）',
    v2ClimbRight: '优化前（r00）vs 采纳版（r04），精这一档',
    v2ClimbRejected: 'r03 拒收（haiku 逐型号护栏触发）',
    v2ClimbSlices: ['v2 全集\n(960)', 'v2 难+极难\n(192)', 'v2 留出集\n(192, 1/5)', 'v2 新鲜集\n(192, 1/1)', 'v1 留出集\n(1,320)'],
    v2ClimbNote: '预登记 TOST + 逐型号护栏 · 精档花费 −29.8%、工具调用 −40.7%',
  },
}
const FONT =
  "-apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif"
const head = (w, h, t) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="${FONT}" font-size="12" fill="${t.ink}">`
const wide = text =>
  [...text].reduce((sum, letter) => sum + (letter.charCodeAt(0) > 255 ? 12.5 : 6.6), 0)

/** A column that stands on the baseline: square below, rounded above. */
function column(x, y, w, h, fill) {
  const r = Math.min(4, h)
  return `<path d="M${x},${y + h}V${y + r}a${r},${r} 0 0 1 ${r},${-r}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}V${y + h}Z" fill="${fill}"/>`
}

/** Grouped columns: one group a slice of the benchmark, one column a way. */
function grouped(theme, lang, { title, groups, columns, values, file, note, width = 860 }) {
  const t = THEME[theme]
  const w = WORDS[lang]
  const [W, H, left, right, top, bottom] = [width, 372, 48, 16, 78, 56]
  const plotW = W - left - right
  const plotH = H - top - bottom
  const band = plotW / groups.length
  const barW = Math.min(22, Math.floor((band - 24) / columns.length) - 2)
  const gap = 2
  const y = v => top + plotH - (v / 100) * plotH
  let out = head(W, H, t)
  out += `<text x="${left}" y="22" font-size="15" font-weight="600">${title}</text>`
  let at = left
  for (const key of columns) {
    out += `<rect x="${at}" y="38" width="12" height="12" rx="3" fill="${t[key]}"/><text x="${at + 18}" y="48" fill="${t.soft}">${w[key]}</text>`
    at += 34 + wide(w[key])
  }
  for (const tick of [0, 25, 50, 75, 100]) {
    out += `<line x1="${left}" x2="${W - right}" y1="${y(tick)}" y2="${y(tick)}" stroke="${t.line}" stroke-width="1"/>`
    out += `<text x="${left - 8}" y="${y(tick) + 4}" text-anchor="end" fill="${t.soft}">${tick}%</text>`
  }
  groups.forEach((group, g) => {
    const width = columns.length * barW + (columns.length - 1) * gap
    const x0 = left + g * band + (band - width) / 2
    columns.forEach((_, c) => {
      const v = values[g][c]
      const x = x0 + c * (barW + gap)
      out += column(x, y(v), barW, Math.max(1, y(0) - y(v)), t[columns[c]])
      out += `<text x="${x + barW / 2}" y="${y(v) - 5}" text-anchor="middle" font-size="${barW < 20 ? 10 : 11}">${Math.round(v)}</text>`
    })
    const [name, sub] = group.split('\n')
    out += `<text x="${left + g * band + band / 2}" y="${H - bottom + 20}" text-anchor="middle" fill="${t.soft}">${name}</text>`
    if (sub !== undefined)
      out += `<text x="${left + g * band + band / 2}" y="${H - bottom + 34}" text-anchor="middle" font-size="11" fill="${t.soft}">${sub}</text>`
  })
  out += `<text x="${W - right}" y="${top - 18}" text-anchor="end" font-size="11" fill="${t.soft}">${note ?? w.note}</text></svg>`
  writeFileSync(join(here, `${file}.${lang}.${theme}.svg`), out)
}

/** Cost against accuracy: five ways, each a labelled dot. */
function frontier(theme, lang) {
  const t = THEME[theme]
  const w = WORDS[lang]
  const [W, H, left, right, top, bottom] = [860, 380, 56, 24, 44, 56]
  const plotW = W - left - right
  const plotH = H - top - bottom
  const x = v => left + (v / 0.46) * plotW
  const y = v => top + plotH - ((v - 40) / 60) * plotH
  const dots = [
    ['blind', w.blind, 'blind', [12, 4, 'start']],
    ['every', w.every, 'every', [12, 4, 'start']],
    ['lean', w.lean, 'lean', [-14, -14, 'end']],
    ['words', w.words, 'soft', [-6, 24, 'end']],
    ['full', w.full, 'full', [12, 16, 'start']],
    ...(ways.prime !== undefined ? [['prime', w.prime, 'prime', [12, -12, 'start']]] : []),
  ]
  let out = head(W, H, t)
  out += `<text x="${left}" y="22" font-size="15" font-weight="600">${w.costTitle}</text>`
  for (const tick of [40, 60, 80, 100]) {
    out += `<line x1="${left}" x2="${W - right}" y1="${y(tick)}" y2="${y(tick)}" stroke="${t.line}"/>`
    out += `<text x="${left - 8}" y="${y(tick) + 4}" text-anchor="end" fill="${t.soft}">${tick}%</text>`
  }
  for (const tick of [0, 0.1, 0.2, 0.3, 0.4])
    out += `<text x="${x(tick)}" y="${H - bottom + 18}" text-anchor="middle" fill="${t.soft}">$${tick.toFixed(2)}</text>`
  out += `<text x="${left + plotW / 2}" y="${H - 14}" text-anchor="middle" fill="${t.soft}">${w.costX}</text>`
  for (const [key, label, colour, [dx, dy, anchor]] of dots) {
    const row = ways[key]
    const cost = Number(row[7]) * 1000
    const share = percent(row[1])
    out += `<circle cx="${x(cost)}" cy="${y(share)}" r="7" fill="${t[colour]}" stroke="${t.surface}" stroke-width="2"/>`
    out += `<text x="${x(cost) + dx}" y="${y(share) + dy}" text-anchor="${anchor}"><tspan font-weight="600">${label}</tspan><tspan fill="${t.soft}"> · ${share}% · $${cost.toFixed(2)}</tspan></text>`
  }
  out += `<text x="${W - right}" y="34" text-anchor="end" font-size="11" fill="${t.soft}">${w.note}</text></svg>`
  writeFileSync(join(here, `cost-vs-accuracy.${lang}.${theme}.svg`), out)
}

const FLOW = {
  en: {
    title: 'What happens to a sentence you say while a window is shared',
    window: ['The window', 'you picked'],
    frames: ['2 frames a second,', 'and the pointer'],
    kernel: 'Device kernel',
    kernelSub: 'Rust, compiled to WebAssembly · no model is asked',
    steps: ['Did the picture change?', 'Is this a screen worth keeping?', 'Where did the pointer rest?', 'Which screens go with this sentence?', 'How much does this sentence need?'],
    outs: [
      ['One line of words', 'to the voice model, at once'],
      ['0 to 3 pictures', 'to the working agent, with your next request'],
      ['Every kept screen', 'on a timeline the agent can look back through'],
    ],
    tags: ['words before pictures', 'changes before everything', 'pull before push'],
  },
  zh: {
    title: '共享着一个窗口时，你说的一句话经过什么',
    window: ['你点选的', '那个窗口'],
    frames: ['每秒两帧，', '加指针的位置'],
    kernel: '设备内核',
    kernelSub: 'Rust 编成 WebAssembly · 不问模型',
    steps: ['画面变了没有？', '这一屏留不留？', '指针停在哪？', '哪几屏属于这一句话？', '这一句要带多少？'],
    outs: [
      ['一行字', '当场告诉通话的模型'],
      ['零到三张图', '随你的下一次交出到后台的 agent'],
      ['留下的每一屏', '进时间线，后台要看更早的自己翻'],
    ],
    tags: ['字先于图', '差先于全', '拉先于推'],
  },
}

/** The path of one sentence: the window, the kernel on the device, and the three places its output goes. */
function flow(theme, lang) {
  const t = THEME[theme]
  const w = FLOW[lang]
  const box = theme === 'light' ? '#f6f8fa' : '#151b23'
  const [W, H] = [860, 330]
  const arrow = (x1, y1, x2, y2) =>
    `<path d="M${x1},${y1}L${x2},${y2}" stroke="${t.soft}" stroke-width="1.5" fill="none" marker-end="url(#tip)"/>`
  let out = head(W, H, t)
  out += `<defs><marker id="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L8,4L0,8Z" fill="${t.soft}"/></marker></defs>`
  out += `<text x="16" y="22" font-size="15" font-weight="600">${w.title}</text>`
  out += `<rect x="16" y="118" width="120" height="92" rx="8" fill="${box}" stroke="${t.line}"/>`
  out += `<rect x="16" y="118" width="120" height="16" rx="8" fill="${t.line}"/>`
  w.window.forEach((line, index) => {
    out += `<text x="76" y="${166 + index * 18}" text-anchor="middle" font-size="13">${line}</text>`
  })
  out += arrow(140, 164, 216, 164)
  w.frames.forEach((line, index) => {
    out += `<text x="76" y="${230 + index * 15}" text-anchor="middle" font-size="11" fill="${t.soft}">${line}</text>`
  })
  out += `<rect x="220" y="50" width="290" height="230" rx="10" fill="${box}" stroke="${t.lean}" stroke-width="1.5"/>`
  out += `<text x="238" y="76" font-size="14" font-weight="600">${w.kernel}</text>`
  out += `<text x="238" y="94" font-size="11" fill="${t.soft}">${w.kernelSub}</text>`
  w.steps.forEach((step, index) => {
    const y = 118 + index * 32
    out += `<circle cx="246" cy="${y - 4}" r="9" fill="${t.lean}"/><text x="246" y="${y}" text-anchor="middle" font-size="11" font-weight="600" fill="#ffffff">${index + 1}</text>`
    out += `<text x="264" y="${y}" font-size="13">${step}</text>`
  })
  const colours = [t.full, t.lean, t.every]
  w.outs.forEach(([lead, rest], index) => {
    const y = 62 + index * 78
    out += arrow(514, 165, 566, y + 28)
    out += `<rect x="570" y="${y}" width="274" height="58" rx="8" fill="${box}" stroke="${t.line}"/>`
    out += `<rect x="570" y="${y}" width="5" height="58" rx="2" fill="${colours[index]}"/>`
    out += `<text x="588" y="${y + 24}" font-size="13" font-weight="600">${lead}</text>`
    out += `<text x="588" y="${y + 43}" font-size="12" fill="${t.soft}">${rest}</text>`
  })
  out += `<text x="${W - 16}" y="${H - 12}" text-anchor="end" font-size="11" fill="${t.soft}">${w.tags.join(' · ')}</text></svg>`
  writeFileSync(join(here, `how-it-works.${lang}.${theme}.svg`), out)
}

// The same benchmark asked of other models: one directory a model and effort, each with the readings its run
// wrote, in the order of what a question costs. The first seven were run first at their own default effort; the
// last four only at high and xhigh.
const NAMES = [
  'deepseek-v4.1-flash',
  'gpt-6-luna',
  'claude-haiku-5.5',
  'minimax-m4',
  'kimi-k3',
  'gpt-6.2-sol',
  'claude-sonnet-5.5',
  'gpt-6.3-astra',
  'gpt-6.2-astra',
  'claude-opus-5.5',
  'claude-fable-5.2',
]
const EFFORTS = ['default', 'high', 'xhigh', 'max']
/** The readings of a model at an effort, or nothing when that run is not in the report. */
function readings(name, effort) {
  const dir = effort === 'default' ? name : `${name}-${effort}`
  const path =
    dir === 'claude-haiku-5.5' ? join(here, '../report/readings.md') : join(here, `../report/models/${dir}/readings.md`)
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined
}
const RUNS = NAMES.map(name => [name, Object.fromEntries(EFFORTS.flatMap(e => (readings(name, e) ? [[e, readings(name, e)]] : [])))])
// The preset charts take each model at its uncapped high effort where available, else max, else default (sonnet ≈ high).
const MODELS = RUNS.flatMap(([name, by]) => {
  const effort = by.high !== undefined ? 'high' : by.max !== undefined ? 'max' : by.default !== undefined ? 'default' : undefined
  return effort === undefined ? [] : [[name, by[effort], effort]]
})
const short = name => name.replace('claude-', '').replace('-flash', '')
const DEFAULT_EFFORT = {
  'deepseek-v4.1-flash': '≈high, 600',
  'gpt-6-luna': '≈med, 600',
  'claude-haiku-5.5': '≈high, 600',
  'minimax-m4': '≈high, 600',
  'kimi-k3': '≈med, 600',
  'gpt-6.2-sol': '≈low-med',
  'claude-sonnet-5.5': '≈high',
}

/** A preset's pass@1 of a run, over the whole set and on the hard scenes, and its cost per question. */
function reading(text, way = 'lean') {
  const row = table('五种做法', text).find(cells => cells[0] === way)
  const rows = table('三层：全部、按档、按领域', text)
  const titles = rows[0].map(title => TITLES[title])
  const hard = rows.find(cells => cells[0] === '档 hard')
  return { all: percent(row[1]), hard: percent(hard[titles.indexOf(way)]), cost: Number(row[7]) }
}
const lean = text => reading(text, 'lean')

/** The legend of the efforts, from x at y. */
function effortLegend(t, w, x, y) {
  let out = ''
  for (const effort of EFFORTS) {
    out += `<circle cx="${x + 6}" cy="${y - 4}" r="6" fill="${t.effort[effort]}"/><text x="${x + 18}" y="${y}" fill="${t.soft}">${w.efforts[effort]}</text>`
    x += 34 + wide(w.efforts[effort])
  }
  return out
}

/** One row a model, one dot an effort, on the whole set and on the hard scenes side by side. */
function effortDots(theme, lang) {
  const t = THEME[theme]
  const w = WORDS[lang]
  const rowH = 30
  const [W, top, labelW, gapW, right] = [900, 94, 146, 56, 24]
  const H = top + RUNS.length * rowH + 42
  const panelW = (W - labelW - gapW - right) / 2
  const panels = [
    { key: 'all', from: 80, to: 100, ticks: [80, 85, 90, 95, 100] },
    { key: 'hard', from: 40, to: 100, ticks: [40, 55, 70, 85, 100] },
  ]
  let out = head(W, H, t)
  out += `<text x="16" y="22" font-size="15" font-weight="600">${w.effortTitle}</text>`
  out += effortLegend(t, w, 16, 50)
  out += `<text x="${W - right}" y="50" text-anchor="end" font-size="11" fill="${t.soft}">${w.effortNote}</text>`
  panels.forEach((panel, p) => {
    const x0 = labelW + p * (panelW + gapW)
    const x = v => x0 + ((v - panel.from) / (panel.to - panel.from)) * panelW
    out += `<text x="${x0}" y="${top - 14}" font-weight="600">${w.effortPanels[p]}</text>`
    for (const tick of panel.ticks) {
      out += `<line x1="${x(tick)}" x2="${x(tick)}" y1="${top - 4}" y2="${top + RUNS.length * rowH}" stroke="${t.line}"/>`
      out += `<text x="${x(tick)}" y="${top + RUNS.length * rowH + 18}" text-anchor="middle" fill="${t.soft}" style="font-variant-numeric:tabular-nums">${tick}%</text>`
    }
    RUNS.forEach(([, by], r) => {
      const cy = top + r * rowH + rowH / 2
      out += `<line x1="${x0}" x2="${x0 + panelW}" y1="${cy}" y2="${cy}" stroke="${t.line}" stroke-opacity="0.55"/>`
      const values = EFFORTS.filter(e => by[e] !== undefined).map(e => [e, lean(by[e])[panel.key]])
      if (values.length === 0) return
      const xs = values.map(([, v]) => x(v))
      out += `<line x1="${Math.min(...xs)}" x2="${Math.max(...xs)}" y1="${cy}" y2="${cy}" stroke="${t.soft}" stroke-width="2"/>`
      for (const [e, v] of values)
        out += `<circle cx="${x(v)}" cy="${cy}" r="6" fill="${t.effort[e]}" stroke="${t.surface}" stroke-width="2"><title>${w.efforts[e]} · ${v}%</title></circle>`
    })
  })
  RUNS.forEach(([name], r) => {
    out += `<text x="${labelW - 14}" y="${top + r * rowH + rowH / 2 + 4}" text-anchor="end">${short(name)}</text>`
  })
  out += '</svg>'
  writeFileSync(join(here, `effort-by-model.${lang}.${theme}.svg`), out)
}

/** Cost against pass@1: one dot a model at an effort, the efforts of a model joined, with Pareto frontier. */
function spend(theme, lang) {
  const t = THEME[theme]
  const w = WORDS[lang]
  const [W, H, left, right, top, bottom] = [900, 450, 56, 120, 74, 56]
  const points = RUNS.map(([name, by]) => [name, EFFORTS.filter(e => by[e] !== undefined).map(e => [e, lean(by[e])])])
  const flat = points.flatMap(([name, ps]) => ps.map(([e, v]) => ({ name, e, cost: v.cost * 1000, all: v.all })))
  const costs = flat.map(p => p.cost)
  const shares = flat.map(p => p.all)
  const [lo, hi] = [Math.log10(Math.min(...costs) / 1.45), Math.log10(Math.max(...costs) * 1.45)]
  const [bottomY, topY] = [Math.floor(Math.min(...shares) / 2) * 2 - 2, Math.ceil(Math.max(...shares) / 2) * 2]
  const plotW = W - left - right
  const plotH = H - top - bottom
  const x = v => left + ((Math.log10(v) - lo) / (hi - lo)) * plotW
  const y = v => top + plotH - ((v - bottomY) / (topY - bottomY)) * plotH

  // Non-dominated frontier: sorted by ascending cost, keeping strictly higher pass@1 (or lower cost at same max).
  const pareto = []
  let best = -1
  for (const pt of [...flat].sort((a, b) => a.cost - b.cost || b.all - a.all)) {
    if (pt.all > best) {
      pareto.push(pt)
      best = pt.all
    }
  }

  let out = head(W, H, t)
  out += `<text x="16" y="22" font-size="15" font-weight="600">${w.spendTitle}</text>`
  out += effortLegend(t, w, 16, 50)
  out += `<line x1="${W - right - 132}" x2="${W - right - 108}" y1="46" y2="46" stroke="${t.lean}" stroke-width="1.5" stroke-dasharray="4 3"/>`
  out += `<text x="${W - right - 102}" y="50" fill="${t.soft}">${w.pareto}</text>`
  for (let tick = bottomY; tick <= topY; tick += 2) {
    out += `<line x1="${left}" x2="${W - right}" y1="${y(tick)}" y2="${y(tick)}" stroke="${t.line}"/>`
    out += `<text x="${left - 8}" y="${y(tick) + 4}" text-anchor="end" fill="${t.soft}" style="font-variant-numeric:tabular-nums">${tick}%</text>`
  }
  for (const tick of [0.1, 0.3, 1, 3, 10, 30, 100])
    if (Math.log10(tick) >= lo && Math.log10(tick) <= hi) {
      out += `<line x1="${x(tick)}" x2="${x(tick)}" y1="${top}" y2="${top + plotH}" stroke="${t.line}" stroke-opacity="0.45"/>`
      out += `<text x="${x(tick)}" y="${H - bottom + 18}" text-anchor="middle" fill="${t.soft}" style="font-variant-numeric:tabular-nums">$${tick}</text>`
    }
  out += `<text x="${left + plotW / 2}" y="${H - 14}" text-anchor="middle" fill="${t.soft}">${w.spendX}</text>`

  if (pareto.length > 1)
    out += `<polyline points="${pareto.map(p => `${x(p.cost)},${y(p.all)}`).join(' ')}" fill="none" stroke="${t.lean}" stroke-width="1.5" stroke-dasharray="4 3" stroke-opacity="0.75"/>`

  const allDots = flat.map(p => ({ x: x(p.cost), y: y(p.all) }))
  const anchors = []
  for (const [name, ps] of points) {
    const xy = ps.map(([e, v]) => [e, x(v.cost * 1000), y(v.all), v])
    if (xy.length > 1)
      out += `<polyline points="${xy.map(([, px, py]) => `${px},${py}`).join(' ')}" fill="none" stroke="${t.soft}" stroke-width="2"/>`
    for (const [e, px, py, v] of xy)
      out += `<circle cx="${px}" cy="${py}" r="6" fill="${t.effort[e]}" stroke="${t.surface}" stroke-width="2"><title>${short(name)} · ${w.efforts[e]} · ${v.all}% · $${(v.cost * 1000).toFixed(2)}</title></circle>`
    const pick = xy.reduce((a, b) => (b[1] > a[1] ? b : a))
    anchors.push({ name: short(name), dotX: pick[1], dotY: pick[2] })
  }

  // Place each model label at the cleanest offset around its rightmost dot, avoiding all dots and placed labels.
  const placed = []
  const candidates = [
    [10, 4, 'start'],
    [0, 22, 'middle'],
    [0, -14, 'middle'],
    [-10, 4, 'end'],
    [10, -10, 'start'],
    [10, 18, 'start'],
    [-10, -10, 'end'],
    [-10, 18, 'end'],
    [0, -24, 'middle'],
    [0, 32, 'middle'],
  ]
  const boxOf = (lx, ly, anchor, text) => {
    const tw = wide(text) + 6
    const x1 = anchor === 'start' ? lx : anchor === 'end' ? lx - tw : lx - tw / 2
    return { x1, x2: x1 + tw, y1: ly - 11, y2: ly + 3 }
  }
  const hitsDot = box => allDots.some(d => d.x >= box.x1 - 9 && d.x <= box.x2 + 9 && d.y >= box.y1 - 9 && d.y <= box.y2 + 9)
  const hitsBox = box => placed.some(b => !(box.x2 + 4 < b.x1 || box.x1 - 4 > b.x2 || box.y2 + 2 < b.y1 || box.y1 - 2 > b.y2))
  for (const item of anchors) {
    let chosen
    for (const [dx, dy, anchor] of candidates) {
      const lx = item.dotX + dx
      const ly = item.dotY + dy
      const box = boxOf(lx, ly, anchor, item.name)
      if (box.x1 < left + 2 || box.x2 > W - 6 || box.y1 < top - 4 || box.y2 > top + plotH + 6) continue
      if (!hitsDot(box) && !hitsBox(box)) {
        chosen = { lx, ly, anchor, box }
        break
      }
    }
    if (!chosen) {
      const [dx, dy, anchor] = candidates[0]
      chosen = { lx: item.dotX + dx, ly: item.dotY + dy, anchor, box: boxOf(item.dotX + dx, item.dotY + dy, anchor, item.name) }
    }
    placed.push(chosen.box)
    out += `<text x="${chosen.lx}" y="${chosen.ly}" text-anchor="${chosen.anchor}">${item.name}</text>`
  }
  out += '</svg>'
  writeFileSync(join(here, `cost-by-model.${lang}.${theme}.svg`), out)
}

/** Cost per 1,000 questions across all models and efforts: log-scale dot plot (Lean vs Prime) + exact tabular values. */
function costPer1k(theme, lang) {
  const t = THEME[theme]
  const w = WORDS[lang]
  const rows = RUNS.flatMap(([name, by]) =>
    EFFORTS.filter(e => by[e] !== undefined).map(e => ({
      label: e === 'default' ? `${short(name)} (${DEFAULT_EFFORT[name] ?? 'default'})` : `${short(name)} (${e})`,
      lean: reading(by[e], 'lean'),
      prime: reading(by[e], 'prime'),
    })),
  ).sort((a, b) => a.lean.cost - b.lean.cost)
  const rowH = 24
  const [W, top, labelW, plotW, col1W, col2W, right] = [960, 94, 214, 446, 146, 134, 20]
  const H = top + rows.length * rowH + 46
  const plotX = labelW
  const costs = rows.flatMap(r => [r.lean.cost * 1000, r.prime.cost * 1000])
  const [lo, hi] = [Math.log10(Math.min(...costs) / 1.3), Math.log10(Math.max(...costs) * 1.3)]
  const x = v => plotX + ((Math.log10(v) - lo) / (hi - lo)) * plotW
  const fmtUsd = v => `$${v < 1 ? v.toFixed(2) : v < 10 ? v.toFixed(2) : v.toFixed(1)}`

  let out = head(W, H, t)
  out += `<text x="16" y="22" font-size="15" font-weight="600">${w.costTableTitle}</text>`
  // Legend: Lean vs Prime
  let at = 16
  for (const [key, label] of [
    ['lean', w.lean],
    ['prime', w.prime],
  ]) {
    out += `<circle cx="${at + 6}" cy="46" r="6" fill="${t[key]}"/><text x="${at + 18}" y="50" fill="${t.soft}">${label}</text>`
    at += 34 + wide(label)
  }
  out += `<text x="${W - right}" y="50" text-anchor="end" font-size="11" fill="${t.soft}">${w.costTableNote}</text>`

  // Column headers
  const c1X = plotX + plotW + col1W - 8
  const c2X = plotX + plotW + col1W + col2W - 4
  out += `<text x="${c1X}" y="${top - 12}" text-anchor="end" font-size="11" font-weight="600" fill="${t.soft}">${w.costTableCols[0]}</text>`
  out += `<text x="${c2X}" y="${top - 12}" text-anchor="end" font-size="11" font-weight="600" fill="${t.soft}">${w.costTableCols[1]}</text>`

  for (const tick of [0.1, 0.3, 1, 3, 10, 30])
    if (Math.log10(tick) >= lo && Math.log10(tick) <= hi) {
      out += `<line x1="${x(tick)}" x2="${x(tick)}" y1="${top - 4}" y2="${top + rows.length * rowH}" stroke="${t.line}"/>`
      out += `<text x="${x(tick)}" y="${top + rows.length * rowH + 18}" text-anchor="middle" fill="${t.soft}" style="font-variant-numeric:tabular-nums">$${tick}</text>`
    }
  out += `<text x="${plotX + plotW / 2}" y="${H - 10}" text-anchor="middle" font-size="11" fill="${t.soft}">${w.costTableX}</text>`

  rows.forEach((row, i) => {
    const cy = top + i * rowH + rowH / 2
    const lc = row.lean.cost * 1000
    const pc = row.prime.cost * 1000
    out += `<line x1="${plotX}" x2="${plotX + plotW}" y1="${cy}" y2="${cy}" stroke="${t.line}" stroke-opacity="0.5"/>`
    out += `<text x="${labelW - 12}" y="${cy + 4}" text-anchor="end">${row.label}</text>`
    out += `<line x1="${x(lc)}" x2="${x(pc)}" y1="${cy}" y2="${cy}" stroke="${t.soft}" stroke-width="2"/>`
    out += `<circle cx="${x(lc)}" cy="${cy}" r="5.5" fill="${t.lean}" stroke="${t.surface}" stroke-width="1.8"><title>${row.label} · ${w.lean} · ${fmtUsd(lc)} · ${row.lean.all}%</title></circle>`
    out += `<circle cx="${x(pc)}" cy="${cy}" r="5.5" fill="${t.prime}" stroke="${t.surface}" stroke-width="1.8"><title>${row.label} · ${w.prime} · ${fmtUsd(pc)} · ${row.prime.all}%</title></circle>`
    out += `<text x="${c1X}" y="${cy + 4}" text-anchor="end" fill="${t.ink}" style="font-variant-numeric:tabular-nums">${fmtUsd(lc)} / ${fmtUsd(pc)}</text>`
    out += `<text x="${c2X}" y="${cy + 4}" text-anchor="end" fill="${t.soft}" style="font-variant-numeric:tabular-nums">${row.lean.all}% / ${row.prime.all}%</text>`
  })
  out += '</svg>'
  writeFileSync(join(here, `cost-per-1k.${lang}.${theme}.svg`), out)
}

/** Benchmark v2 before-vs-after Pareto shift: faceted small multiples for Lean and Prime so each series keeps its own hue. */
function v2Pareto(theme, lang) {
  if (!v2Ledger?.final_verifications?.full_v2_20scenes_960evals_per_way) return
  const t = THEME[theme]
  const w = WORDS[lang]
  const byModel = v2Ledger.final_verifications.full_v2_20scenes_960evals_per_way.by_model
  const order = [
    ['claude-haiku-5.5@high', 'haiku-5.5'],
    ['deepseek-v4.1-flash@high', 'deepseek-v4.1'],
    ['gpt-6.2-sol@high', 'gpt-6.2-sol'],
    ['claude-opus-5.5@high', 'opus-5.5'],
  ]
  const [W, H, left, gapW, right, top, bottom] = [940, 410, 52, 58, 24, 92, 54]
  const panelW = (W - left - gapW - right) / 2
  const plotH = H - top - bottom
  const [lo, hi] = [Math.log10(0.8), Math.log10(85)]
  const [yMin, yMax] = [76, 100]
  const y = v => top + plotH - ((v - yMin) / (yMax - yMin)) * plotH

  let out = head(W, H, t)
  out += `<defs>`
  for (const key of ['lean', 'prime'])
    out += `<marker id="arr-${key}" viewBox="0 0 8 8" refX="6.5" refY="4" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0,0.8L7.2,4L0,7.2Z" fill="${t[key]}"/></marker>`
  out += `</defs>`
  out += `<text x="16" y="22" font-size="15" font-weight="600">${w.v2ParetoTitle}</text>`
  // Legend: hollow circle r00 -> filled circle r04
  out += `<circle cx="22" cy="46" r="5.5" fill="${t.surface}" stroke="${t.soft}" stroke-width="2"/><text x="34" y="50" fill="${t.soft}">${w.v2Before}</text>`
  const leg2 = 52 + wide(w.v2Before)
  out += `<circle cx="${leg2 + 6}" cy="46" r="6" fill="${t.lean}" stroke="${t.surface}" stroke-width="1.8"/><text x="${leg2 + 18}" y="50" fill="${t.soft}">${w.v2After}</text>`
  out += `<text x="${W - right}" y="50" text-anchor="end" font-size="11" fill="${t.soft}">${w.v2ParetoNote}</text>`

  const panels = [
    { key: 'lean', title: w.lean, pooled: v2Ledger.final_verifications.full_v2_20scenes_960evals_per_way.lean_pooled },
    { key: 'prime', title: w.prime, pooled: v2Ledger.final_verifications.full_v2_20scenes_960evals_per_way.prime_pooled },
  ]
  panels.forEach((panel, p) => {
    const x0 = left + p * (panelW + gapW)
    const x = v => x0 + ((Math.log10(v) - lo) / (hi - lo)) * panelW
    const p0 = (panel.pooled.r00 * 100).toFixed(1)
    const p4 = (panel.pooled.r04 * 100).toFixed(1)
    const c0 = panel.pooled.usd_per_1k_r04_vs_r00[1].toFixed(1)
    const c4 = panel.pooled.usd_per_1k_r04_vs_r00[0].toFixed(1)
    out += `<text x="${x0}" y="${top - 14}" font-weight="600">${panel.title}</text>`
    out += `<text x="${x0 + panelW}" y="${top - 14}" text-anchor="end" font-size="11" fill="${t.soft}" style="font-variant-numeric:tabular-nums">${p0}% → ${p4}% · $${c0} → $${c4}/1k</text>`

    for (const tick of [76, 80, 84, 88, 92, 96, 100]) {
      out += `<line x1="${x0}" x2="${x0 + panelW}" y1="${y(tick)}" y2="${y(tick)}" stroke="${t.line}"/>`
      if (p === 0 || tick % 8 === 4 || tick === 100 || tick === 76)
        out += `<text x="${x0 - 8}" y="${y(tick) + 4}" text-anchor="end" fill="${t.soft}" style="font-variant-numeric:tabular-nums">${tick}%</text>`
    }
    for (const tick of [1, 3, 10, 30, 70]) {
      out += `<line x1="${x(tick)}" x2="${x(tick)}" y1="${top}" y2="${top + plotH}" stroke="${t.line}" stroke-opacity="0.45"/>`
      out += `<text x="${x(tick)}" y="${H - bottom + 18}" text-anchor="middle" fill="${t.soft}" style="font-variant-numeric:tabular-nums">$${tick}</text>`
    }

    const pts = order.map(([id, label]) => {
      const m = byModel[id][panel.key]
      return {
        label,
        x0: x(m.usd_r00),
        y0: y(m.r00 * 100),
        x4: x(m.usd_r04),
        y4: y(m.r04 * 100),
        r00: (m.r00 * 100).toFixed(1),
        r04: (m.r04 * 100).toFixed(1),
        u0: m.usd_r00,
        u4: m.usd_r04,
      }
    })

    // Non-dominated frontiers before (dashed grey) and after (solid series hue)
    const frontierOf = (items, kx, ky, kv, ku) => {
      const res = []
      let best = -1
      for (const it of [...items].sort((a, b) => a[ku] - b[ku] || Number(b[kv]) - Number(a[kv]))) {
        if (Number(it[kv]) > best) {
          res.push(`${it[kx]},${it[ky]}`)
          best = Number(it[kv])
        }
      }
      return res
    }
    const f0 = frontierOf(pts, 'x0', 'y0', 'r00', 'u0')
    const f4 = frontierOf(pts, 'x4', 'y4', 'r04', 'u4')
    if (f0.length > 1)
      out += `<polyline points="${f0.join(' ')}" fill="none" stroke="${t.soft}" stroke-width="1.4" stroke-dasharray="3 3" stroke-opacity="0.7"/>`
    if (f4.length > 1)
      out += `<polyline points="${f4.join(' ')}" fill="none" stroke="${t[panel.key]}" stroke-width="1.8" stroke-dasharray="5 3" stroke-opacity="0.85"/>`

    for (const pt of pts) {
      const dx = pt.x4 - pt.x0
      const dy = pt.y4 - pt.y0
      const dist = Math.hypot(dx, dy)
      if (dist > 10) {
        const ux = dx / dist
        const uy = dy / dist
        out += `<line x1="${pt.x0 + ux * 7}" y1="${pt.y0 + uy * 7}" x2="${pt.x4 - ux * 8.5}" y2="${pt.y4 - uy * 8.5}" stroke="${t[panel.key]}" stroke-width="1.8" marker-end="url(#arr-${panel.key})"/>`
      }
      out += `<circle cx="${pt.x0}" cy="${pt.y0}" r="5.5" fill="${t.surface}" stroke="${t.soft}" stroke-width="2"><title>${pt.label} · r00 · ${pt.r00}% · $${pt.u0.toFixed(2)}/1k</title></circle>`
      out += `<circle cx="${pt.x4}" cy="${pt.y4}" r="6" fill="${t[panel.key]}" stroke="${t.surface}" stroke-width="2"><title>${pt.label} · r04 · ${pt.r04}% · $${pt.u4.toFixed(2)}/1k</title></circle>`
    }

    // Collision-free direct labels anchored on r04 marks
    const allMarks = pts.flatMap(pt => [
      { x: pt.x0, y: pt.y0 },
      { x: pt.x4, y: pt.y4 },
    ])
    const placed = []
    const offsets = [
      [10, -11, 'start'],
      [10, 4, 'start'],
      [10, 16, 'start'],
      [-10, -10, 'end'],
      [-10, 4, 'end'],
      [0, -13, 'middle'],
      [0, 20, 'middle'],
    ]
    for (const pt of pts) {
      const diff = (Number(pt.r04) - Number(pt.r00)).toFixed(1)
      const sign = Number(diff) > 0 ? `+${diff}` : diff
      const txt = `${pt.label} (${sign}pt)`
      let chosen
      for (const [ox, oy, anchor] of offsets) {
        const lx = pt.x4 + ox
        const ly = pt.y4 + oy
        const tw = wide(txt) + 4
        const x1 = anchor === 'start' ? lx : anchor === 'end' ? lx - tw : lx - tw / 2
        const box = { x1, x2: x1 + tw, y1: ly - 11, y2: ly + 3 }
        if (box.x1 < x0 + 2 || box.x2 > x0 + panelW - 2 || box.y1 < top + 2 || box.y2 > top + plotH - 2) continue
        const hitM = allMarks.some(m => m.x >= box.x1 - 7 && m.x <= box.x2 + 7 && m.y >= box.y1 - 7 && m.y <= box.y2 + 7)
        const hitB = placed.some(b => !(box.x2 + 3 < b.x1 || box.x1 - 3 > b.x2 || box.y2 + 2 < b.y1 || box.y1 - 2 > b.y2))
        if (!hitM && !hitB) {
          chosen = { lx, ly, anchor, box }
          break
        }
      }
      if (!chosen) {
        const anchor = pt.x4 > x0 + panelW * 0.62 ? 'end' : 'start'
        const lx = pt.x4 + (anchor === 'end' ? -10 : 10)
        const ly = Math.max(top + 14, pt.y4 - 10)
        const tw = wide(txt) + 4
        const x1 = anchor === 'start' ? lx : lx - tw
        chosen = { lx, ly, anchor, box: { x1, x2: x1 + tw, y1: ly - 11, y2: ly + 3 } }
      }
      placed.push(chosen.box)
      out += `<text x="${chosen.lx}" y="${chosen.ly}" text-anchor="${chosen.anchor}" font-size="11" fill="${t.ink}">${txt}</text>`
    }
  })

  out += `<text x="${left + panelW + gapW / 2}" y="${H - 12}" text-anchor="middle" fill="${t.soft}">${w.costTableX}</text>`
  out += '</svg>'
  writeFileSync(join(here, `v2-pareto-shift.${lang}.${theme}.svg`), out)
}

/** Hillclimb trajectory across r00..r04 (including rejected r03) and sealed holdout / fresh verification. */
function v2Climb(theme, lang) {
  if (!v2Ledger?.final_verifications) return
  const t = THEME[theme]
  const w = WORDS[lang]
  const fv = v2Ledger.final_verifications
  const [W, H, left, gapW, right, top, bottom] = [940, 390, 48, 64, 20, 92, 58]
  const leftW = 370
  const rightX = left + leftW + gapW
  const rightW = W - rightX - right
  const plotH = H - top - bottom

  let out = head(W, H, t)
  out += `<text x="16" y="22" font-size="15" font-weight="600">${w.v2ClimbTitle}</text>`
  // Legend: Lean circle, Prime diamond, r00 grey bar, r04 Prime bar, rejected x
  let at = 16
  out += `<circle cx="${at + 6}" cy="46" r="5.5" fill="${t.lean}"/><text x="${at + 17}" y="50" fill="${t.soft}">${w.lean}</text>`
  at += 30 + wide(w.lean)
  out += `<polygon points="${at + 6},39.5 ${at + 12.5},46 ${at + 6},52.5 ${at - 0.5},46" fill="${t.prime}"/><text x="${at + 18}" y="50" fill="${t.soft}">${w.prime}</text>`
  at += 32 + wide(w.prime)
  out += `<text x="${at + 5}" y="51" font-size="13" font-weight="700" fill="${t.every}">×</text><text x="${at + 17}" y="50" fill="${t.soft}">${w.v2ClimbRejected}</text>`
  out += `<text x="${W - right}" y="50" text-anchor="end" font-size="11" fill="${t.soft}">${w.v2ClimbNote}</text>`

  // Left panel: rounds r00, r01, r02, r03 (rejected), r04 on diag+tune (85%..98%)
  const [yLo, yHi] = [86, 98]
  const yL = v => top + plotH - ((v - yLo) / (yHi - yLo)) * plotH
  const rounds = ['r00', 'r01', 'r02', 'r03', 'r04']
  const leanR = [89.9, 92.5, 94.4, 93.8, 95.1]
  const primeR = [88.7, 92.2, 95.5, 95.0, 95.5]
  const xL = i => left + 20 + (i / (rounds.length - 1)) * (leftW - 40)

  out += `<text x="${left}" y="${top - 14}" font-weight="600">${w.v2ClimbLeft}</text>`
  for (const tick of [86, 89, 92, 95, 98]) {
    out += `<line x1="${left}" x2="${left + leftW}" y1="${yL(tick)}" y2="${yL(tick)}" stroke="${t.line}"/>`
    out += `<text x="${left - 8}" y="${yL(tick) + 4}" text-anchor="end" fill="${t.soft}" style="font-variant-numeric:tabular-nums">${tick}%</text>`
  }
  rounds.forEach((r, i) => {
    out += `<text x="${xL(i)}" y="${H - bottom + 20}" text-anchor="middle" fill="${r === 'r03' ? t.every : t.soft}" font-weight="${r === 'r04' ? '600' : '400'}">${r}</text>`
  })
  // Adopted trajectory skips r03 (connects r00 -> r01 -> r02 -> r04)
  const adoptedIdx = [0, 1, 2, 4]
  out += `<polyline points="${adoptedIdx.map(i => `${xL(i)},${yL(leanR[i])}`).join(' ')}" fill="none" stroke="${t.lean}" stroke-width="2"/>`
  out += `<polyline points="${adoptedIdx.map(i => `${xL(i)},${yL(primeR[i])}`).join(' ')}" fill="none" stroke="${t.prime}" stroke-width="2" stroke-dasharray="5 3"/>`
  // Dotted branch to rejected r03
  out += `<line x1="${xL(2)}" y1="${yL(leanR[2])}" x2="${xL(3)}" y2="${yL(leanR[3])}" stroke="${t.every}" stroke-width="1.4" stroke-dasharray="2 3"/>`
  for (const i of adoptedIdx) {
    out += `<circle cx="${xL(i)}" cy="${yL(leanR[i])}" r="5.5" fill="${t.lean}" stroke="${t.surface}" stroke-width="1.8"><title>${rounds[i]} · ${w.lean} · ${leanR[i]}%</title></circle>`
    const px = xL(i)
    const py = yL(primeR[i])
    out += `<polygon points="${px},${py - 6.5} ${px + 6.5},${py} ${px},${py + 6.5} ${px - 6.5},${py}" fill="${t.prime}" stroke="${t.surface}" stroke-width="1.6"><title>${rounds[i]} · ${w.prime} · ${primeR[i]}%</title></polygon>`
  }
  // Rejected r03 markers
  out += `<text x="${xL(3)}" y="${yL(leanR[3]) + 5}" text-anchor="middle" font-size="15" font-weight="700" fill="${t.every}"><title>r03 rejected · Lean 93.8% (haiku −4.9pt)</title>×</text>`
  out += `<text x="${xL(0) + 6}" y="${yL(primeR[0]) + 17}" font-size="11" fill="${t.soft}">88.7%</text>`
  out += `<text x="${xL(4) - 6}" y="${yL(primeR[4]) - 11}" text-anchor="end" font-size="11" font-weight="600" fill="${t.ink}">95.5% (−31% $)</text>`

  // Right panel: grouped bars (r00 grey vs r04 Prime) across all 5 evaluation slices
  const slices = [
    [fv.full_v2_20scenes_960evals_per_way.prime_pooled.r00 * 100, fv.full_v2_20scenes_960evals_per_way.prime_pooled.r04 * 100],
    [fv.full_v2_20scenes_960evals_per_way.prime_hard_extreme_pooled.r00 * 100, fv.full_v2_20scenes_960evals_per_way.prime_hard_extreme_pooled.r04 * 100],
    [fv.holdout_v2_4scenes.prime_pooled.r00 * 100, fv.holdout_v2_4scenes.prime_pooled.r04 * 100],
    [fv.fresh_v2_4scenes_one_shot.prime_pooled.r00 * 100, fv.fresh_v2_4scenes_one_shot.prime_pooled.r04 * 100],
    [fv.holdout_v1_20scenes.prime_pooled.r00 * 100, fv.holdout_v1_20scenes.prime_pooled.r04 * 100],
  ]
  const yR = v => top + plotH - ((v - 50) / 50) * plotH
  out += `<text x="${rightX}" y="${top - 14}" font-weight="600">${w.v2ClimbRight}</text>`
  for (const tick of [50, 60, 70, 80, 90, 100]) {
    out += `<line x1="${rightX}" x2="${rightX + rightW}" y1="${yR(tick)}" y2="${yR(tick)}" stroke="${t.line}"/>`
    out += `<text x="${rightX - 8}" y="${yR(tick) + 4}" text-anchor="end" fill="${t.soft}" style="font-variant-numeric:tabular-nums">${tick}%</text>`
  }
  const band = rightW / slices.length
  const barW = 22
  const gap = 3
  slices.forEach(([b0, b4], g) => {
    const x0 = rightX + g * band + (band - (2 * barW + gap)) / 2
    out += column(x0, yR(b0), barW, Math.max(1, yR(50) - yR(b0)), t.blind)
    out += `<text x="${x0 + barW / 2}" y="${yR(b0) - 5}" text-anchor="middle" font-size="10.5" fill="${t.soft}">${Math.round(b0)}</text>`
    out += column(x0 + barW + gap, yR(b4), barW, Math.max(1, yR(50) - yR(b4)), t.prime)
    out += `<text x="${x0 + barW + gap + barW / 2}" y="${yR(b4) - 5}" text-anchor="middle" font-size="10.5" font-weight="600">${Math.round(b4)}</text>`
    const [l1, l2] = w.v2ClimbSlices[g].split('\n')
    out += `<text x="${rightX + g * band + band / 2}" y="${H - bottom + 19}" text-anchor="middle" font-size="11.5" fill="${t.soft}">${l1}</text>`
    if (l2) out += `<text x="${rightX + g * band + band / 2}" y="${H - bottom + 34}" text-anchor="middle" font-size="10.5" fill="${t.soft}">${l2}</text>`
  })

  out += '</svg>'
  writeFileSync(join(here, `v2-climb-rounds.${lang}.${theme}.svg`), out)
}

// The layers table heads its columns with the ways' names in Chinese; a chart takes the ways it draws by name.
const TITLES = { 不看: 'blind', 只给字: 'words', 省: 'lean', 准: 'full', 每句都带图: 'every', 精: 'prime' }
const heads = table('三层：全部、按档、按领域')[0].map(title => TITLES[title])
const COLUMNS = ['blind', 'every', 'lean', 'full', 'prime'].filter(way => heads.includes(way))
const pick = row => COLUMNS.map(way => percent(row[heads.indexOf(way)]))
const PRESETS = ['blind', 'lean', 'full', 'prime']
// What the two charts by model draw: the baseline is the same everywhere and says nothing about a preset.
const SHOWN = ['lean', 'full', 'prime']
for (const theme of ['light', 'dark'])
  for (const lang of ['en', 'zh']) {
    const w = WORDS[lang]
    grouped(theme, lang, {
      title: w.tierTitle,
      groups: w.tiers,
      columns: COLUMNS,
      file: 'accuracy-by-tier',
      values: ['档 easy', '档 middle', '档 hard', '档 control'].map(key => pick(layers[key])),
    })
    grouped(theme, lang, {
      title: w.domainTitle,
      groups: w.domains,
      columns: COLUMNS,
      file: 'accuracy-by-domain',
      values: ['shopping', 'coding', 'office', 'health', 'design'].map(key =>
        pick(layers[`领域 ${key}`]),
      ),
    })
    frontier(theme, lang)
    flow(theme, lang)
    if (RUNS.some(([, by]) => by.high !== undefined)) {
      effortDots(theme, lang)
      spend(theme, lang)
      costPer1k(theme, lang)
    }
    v2Pareto(theme, lang)
    v2Climb(theme, lang)
    if (MODELS.length > 1)
      grouped(theme, lang, {
        title: w.modelTitle,
        groups: MODELS.map(([name, , effort]) => `${short(name)}\n${effort === 'default' ? (DEFAULT_EFFORT[name] ?? 'default') : effort}`),
        width: 1080,
        columns: SHOWN.filter(way => MODELS.every(([, text]) => table('五种做法', text).some(row => row[0] === way))),
        file: 'accuracy-by-model',
        note: w.modelNote,
        values: MODELS.map(([, text]) => {
          const rows = Object.fromEntries(table('五种做法', text).slice(1).map(row => [row[0], row]))
          return SHOWN.filter(key => rows[key] !== undefined).map(key => percent(rows[key][1]))
        }),
      })
    if (MODELS.length > 1)
      grouped(theme, lang, {
        title: w.hardTitle,
        groups: MODELS.map(([name, , effort]) => `${short(name)}\n${effort === 'default' ? (DEFAULT_EFFORT[name] ?? 'default') : effort}`),
        width: 1080,
        columns: SHOWN.filter(way => MODELS.every(([, text]) => table('三层：全部、按档、按领域', text)[0].map(t => TITLES[t]).includes(way))),
        file: 'hard-by-model',
        note: w.modelNote,
        values: MODELS.map(([, text]) => {
          const rows = table('三层：全部、按档、按领域', text)
          const titles = rows[0].map(title => TITLES[title])
          const hard = rows.find(row => row[0] === '档 hard')
          return SHOWN.filter(key => titles.includes(key)).map(key => percent(hard[titles.indexOf(key)]))
        }),
      })
  }
console.log('charts written')
