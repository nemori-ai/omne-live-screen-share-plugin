// Draws the charts of the front page and the report from the tables of docs/report/readings.md, so a number on
// a chart is a number of the report. usage: node docs/media/build-charts.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const report = readFileSync(join(here, '../report/readings.md'), 'utf8')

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
    tierTitle: 'Questions answered right, by how hard the scene is',
    domainTitle: 'Questions answered right, by domain',
    costTitle: 'What an answer costs, and how often it is right',
    costX: 'US dollars per 1,000 questions',
    modelTitle: 'Questions answered right, by the model behind the call',
    hardTitle: 'The hard scenes: questions answered right, by the model behind the call',
    modelNote: 'kernel 0.1.0 · Kimi and Sonnet asked once, the others three times',
    note: '470 questions × 3 runs · claude-haiku-5.5 · kernel 0.1.0',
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
    tierTitle: '答对率，按场景的难度',
    domainTitle: '答对率，按领域',
    costTitle: '一次回答花多少，答对多少',
    costX: '每 1000 道题的花费（美元）',
    modelTitle: '答对率，按后台用的型号',
    hardTitle: '难档的答对率，按后台用的型号',
    modelNote: '内核 0.1.0 · Kimi 与 Sonnet 每题问一遍，其余三遍',
    note: '470 道题 × 3 遍 · claude-haiku-5.5 · 内核 0.1.0',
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
function grouped(theme, lang, { title, groups, columns, values, file, note }) {
  const t = THEME[theme]
  const w = WORDS[lang]
  const [W, H, left, right, top, bottom] = [860, 360, 48, 16, 78, 44]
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
    out += `<text x="${left + g * band + band / 2}" y="${H - bottom + 20}" text-anchor="middle" fill="${t.soft}">${group}</text>`
  })
  out += `<text x="${W - right}" y="${H - 6}" text-anchor="end" font-size="11" fill="${t.soft}">${note ?? w.note}</text></svg>`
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
    ['lean', w.lean, 'lean', [-12, -10, 'end']],
    ['words', w.words, 'soft', [0, 26, 'middle']],
    ['full', w.full, 'full', [12, -10, 'start']],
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

// The same benchmark asked of other models: one directory a model, each with the readings its run wrote, in the
// order of what a question costs.
const MODELS = [
  'deepseek-v4.1-flash',
  'gpt-6-luna',
  'claude-haiku-5.5',
  'minimax-m4',
  'kimi-k3',
  'gpt-6.2-sol',
  'claude-sonnet-5.5',
].flatMap(name => {
  const path = name === 'claude-haiku-5.5' ? join(here, '../report/readings.md') : join(here, `../report/models/${name}/readings.md`)
  return existsSync(path) ? [[name, readFileSync(path, 'utf8')]] : []
})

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
    if (MODELS.length > 1)
      grouped(theme, lang, {
        title: w.modelTitle,
        groups: MODELS.map(([name]) => name.replace('claude-', '').replace('-flash', '')),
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
        groups: MODELS.map(([name]) => name.replace('claude-', '').replace('-flash', '')),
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
