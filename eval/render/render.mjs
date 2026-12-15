// Renders a scenario into a recording: for each piece of data and each take, the frames of the page twice a
// second, the pointer twenty times a second and the sentences, on one clock that starts when the page is shown.
// The clock is the script's, not the wall's: nothing here waits for time to pass, so two runs give the same bytes.
// usage: node render.mjs --scenario <dir> --base-url <url> --image <digest> --out <dir>
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { chromium } from 'playwright'
import { STEP_MS, numbers, path } from './pointer.mjs'

const FRAME_MS = 500
const STILL = `*, *::before, *::after {
  animation: none !important; transition: none !important; caret-color: transparent !important;
  scroll-behavior: auto !important;
}`

function argumentsOf(argv) {
  const given = {}
  for (let index = 0; index < argv.length; index += 2) given[argv[index].replace(/^--/, '')] = argv[index + 1]
  for (const name of ['scenario', 'base-url', 'image', 'out'])
    if (given[name] === undefined) throw new Error(`--${name} is missing`)
  return given
}

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const read = (directory, name) => JSON.parse(readFileSync(join(directory, name), 'utf8'))
const filled = (text, data) => text.replace(/\{(\w+)\}/g, (_, name) => String(data[name]))
/** A seed from a name, the same wherever it is computed. */
const seedOf = name => Number.parseInt(sha256(name).slice(0, 8), 16)

/** The steps before the clock starts: signing in, dismissing what an application greets a first visit with. */
async function prepared(page, steps) {
  for (const step of steps ?? []) {
    if (step.fill !== undefined) await page.locator(step.fill).first().fill(step.with)
    if (step.click !== undefined)
      await page.locator(step.click).first().click({ timeout: step.timeout ?? 30_000 })
    if (step.press !== undefined) await page.keyboard.press(step.press)
    if (step.await !== undefined) await page.locator(step.await).first().waitFor({ timeout: 120_000 })
    if (step.gone !== undefined)
      await page.locator(step.gone).first().waitFor({ state: 'detached', timeout: 120_000 })
    if (step.scroll !== undefined) await page.evaluate(top => window.scrollTo(0, top), step.scroll)
  }
}

async function shown(page, url, steps, script) {
  await page.goto(url, { waitUntil: script.settle ?? 'networkidle', timeout: 120_000 })
  await prepared(page, steps)
  // An application that draws on a canvas has no CSS animation to still, and one that forbids an inline style may
  // close its own session over the refusal: such a scenario says freeze false and nothing is injected.
  if (script.freeze !== false) {
    await page.addStyleTag({ content: STILL })
    await page.evaluate(async () => {
      await document.fonts.ready
      const pending = [...document.images].filter(image => !image.complete)
      await Promise.all(pending.map(image => new Promise(done => (image.onload = image.onerror = done))))
    })
  }
}

/** Waits for the page to have painted, but not for ever: an application that draws on a canvas may never ask for a frame. */
const settled = page =>
  page.evaluate(
    () =>
      new Promise(done => {
        setTimeout(done, 150)
        requestAnimationFrame(() => requestAnimationFrame(done))
      }),
  )

async function rectOf(page, selector, instant = false) {
  const loc = page.locator(selector).first()
  if (instant && (await loc.count()) === 0) return null
  const box = await loc.boundingBox(instant ? { timeout: 200 } : undefined)
  if (box === null) throw new Error(`nothing on the page matches ${selector}`)
  return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) }
}

/** The answer the page itself shows, to hold against the one the question file states. */
async function checked(page, question, data) {
  if (question.check === undefined) return
  const text = ((await page.locator(question.check.selector).first().textContent()) ?? '').trim()
  const shownAnswer = question.check.strip === undefined ? text : text.replace(question.check.strip, '')
  const stated = question.answer[data.id]
  if (shownAnswer !== stated)
    throw new Error(`${question.id} for ${data.id}: the page shows ${shownAnswer}, the question file states ${stated}`)
}

async function take({ page, page2, script, data, taken, question, seed, frame, given }) {
  const { width, height } = script.viewport
  const title = taken.title ?? (await page.title())
  const lines = [`open 1 ${script.window} · ${title.slice(0, 80)}`]
  if (page2 !== null) {
    const title2 = taken.title2 ?? (await page2.title())
    lines.push(`open 2 ${script.window2 ?? script.window} · ${title2.slice(0, 80)}`)
  }
  const pages = { 1: page, 2: page2 }
  const bases = {
    1: given['base-url'],
    2: taken.base_url2 ?? script.base_url2 ?? given['base-url-2'] ?? given['base-url'],
  }
  const closed = { 1: false, 2: page2 === null }
  const next = numbers(seed)
  const moves = new Map()
  const targets = {}
  const sentences = []
  let pointer = null
  let pointerStream = 1
  for (let at = 0; at <= taken.end; at += STEP_MS) {
    for (const event of taken.events) {
      if (event.at !== at) continue
      const stream = event.stream ?? 1
      const on = pages[stream]
      if (event.close === true && !closed[stream]) {
        closed[stream] = true
        lines.push(`close ${stream}`)
        continue
      }
      if (on === null || closed[stream]) continue
      if (event.scroll !== undefined) await on.evaluate(top => window.scrollTo(0, top), event.scroll)
      if (event.scroll_in !== undefined)
        await on.evaluate(
          ({ selector, top, left }) => {
            const node = document.querySelector(selector)
            if (node !== null) {
              if (top !== undefined) node.scrollTop = top
              if (left !== undefined) node.scrollLeft = left
            }
          },
          event.scroll_in,
        )
      if (event.click !== undefined) await on.locator(filled(event.click, data)).first().click()
      if (event.hover !== undefined) await on.locator(filled(event.hover, data)).first().hover()
      if (event.fill !== undefined) await on.locator(filled(event.fill, data)).first().fill(filled(event.with ?? '', data))
      if (event.press !== undefined) await on.keyboard.press(event.press)
      if (event.open !== undefined)
        await on.goto(bases[stream] + filled(event.open, data), {
          waitUntil: script.settle ?? 'networkidle',
          timeout: 120_000,
        })
      if (event.await !== undefined)
        await on.locator(filled(event.await, data)).first().waitFor({ timeout: 120_000 })
      if (event.point !== undefined) {
        const rect = await rectOf(on, filled(event.point, data))
        const to = {
          x: rect.x + Math.round((rect.width * (30 + (next() % 41))) / 100),
          y: rect.y + Math.round((rect.height * (30 + (next() % 41))) / 100),
        }
        const from = pointer !== null && pointerStream === stream ? pointer : { x: next() % width, y: height - 1 }
        const points = path({ from, to, seed: next(), rest: event.rest })
        points.forEach((point, index) => moves.set(at + (index + 1) * STEP_MS, { stream, point }))
      }
    }
    if (moves.has(at)) {
      const moved = moves.get(at)
      pointer = moved.point
      pointerStream = moved.stream
      const on = pages[pointerStream]
      if (on !== null && !closed[pointerStream]) await on.mouse.move(pointer.x, pointer.y)
    }
    const streams = page2 === null ? [1] : [1, 2]
    for (const stream of streams) {
      if (closed[stream]) continue
      const inside =
        pointer !== null &&
        pointerStream === stream &&
        pointer.x >= 0 &&
        pointer.x < width &&
        pointer.y >= 0 &&
        pointer.y < height
      lines.push(
        inside
          ? `pointer ${stream} ${at} ${Math.round((pointer.x * 10000) / width)} ${Math.round((pointer.y * 10000) / height)}`
          : `pointer ${stream} ${at} -`,
      )
    }
    for (const stream of streams) {
      if (closed[stream]) continue
      const on = pages[stream]
      const unseen = taken.events.find(
        event =>
          event.blind !== undefined &&
          (event.stream ?? 1) === stream &&
          at >= event.blind.from &&
          at <= event.blind.to,
      )
      if (unseen !== undefined) {
        if (at % FRAME_MS === 0) lines.push(`blind ${stream} ${at} ${unseen.blind.why}`)
      } else if (at % FRAME_MS === 0) {
        await settled(on)
        lines.push(`frame ${stream} ${at} ${frame(await on.screenshot({ type: 'png' }))}`)
        for (const event of taken.events) {
          if (event.target === undefined || (event.stream ?? 1) !== stream) continue
          targets[event.target] ??= []
          // A target is on the screen only while its page is: after the window moves on, it has no rectangle.
          const where = await rectOf(on, filled(event.point, data), true).catch(() => null)
          if (where !== null) targets[event.target].push({ at, stream, ...where })
        }
      }
    }
    for (const event of taken.events) {
      if (event.say === undefined) continue
      if (event.from === at) lines.push(`speech-start ${at}`)
      if (event.to === at) {
        lines.push(`speech-end ${at}`)
        sentences.push({ from: event.from, to: event.to, text: filled(event.say, data), asks: event.asks === true })
        if (event.asks === true && question.check_box !== undefined) {
          const checkStream = question.check_box.stream ?? 1
          const on = pages[checkStream]
          const box = await rectOf(on, filled(question.check_box.selector, data))
          const scaleTo = 1280 / Math.max(width, height)
          const actual = [
            Math.round(box.x * scaleTo),
            Math.round(box.y * scaleTo),
            Math.round(box.width * scaleTo),
            Math.round(box.height * scaleTo),
          ].join(',')
          const stated = question.answer[data.id]
          if (stated !== '__PRINT__' && actual !== stated)
            throw new Error(`${question.id} for ${data.id}: box is ${actual}, question states ${stated}`)
          if (stated === '__PRINT__') console.log(`BOX_TRUTH ${question.id} ${data.id}: "${actual}"`)
          targets.__box__ = { x: Math.round(box.x * scaleTo), y: Math.round(box.y * scaleTo), width: Math.round(box.width * scaleTo), height: Math.round(box.height * scaleTo), actual }
        }
      }
    }
  }
  return {
    clip: `${lines.join('\n')}\n`,
    take: { data: data.id, question: question.id, viewport: script.viewport, scale: script.scale ?? 1, sentences, targets },
  }
}

function filesUnder(directory) {
  return readdirSync(directory).flatMap(name => {
    const at = join(directory, name)
    return statSync(at).isDirectory() ? filesUnder(at) : [at]
  })
}

async function main() {
  const given = argumentsOf(process.argv.slice(2))
  const about = read(given.scenario, 'about.json')
  const script = read(given.scenario, 'script.json')
  const { questions } = read(given.scenario, 'questions.json')
  for (const taken of script.takes)
    for (const event of taken.events)
      for (const time of [event.at, event.from, event.to])
        if (time !== undefined && time % STEP_MS !== 0) throw new Error(`a time of ${time} ms is off the grid of ${STEP_MS}`)
  mkdirSync(join(given.out, 'frames'), { recursive: true })
  const frame = bytes => {
    const name = sha256(bytes).slice(0, 16)
    writeFileSync(join(given.out, 'frames', `${name}.png`), bytes)
    return name
  }
  const say = (...words) => console.log(new Date().toISOString().slice(11, 19), ...words)
  say('browser')
  // The headless shell is what a machine running this is likely to have; the full browser is not needed to render
  // a page. A machine with neither says so here, with the one command that fixes it, instead of waiting forever.
  const browser = await chromium
    .launch({ channel: 'chromium-headless-shell' })
    .catch(async () => chromium.launch())
    .catch(failure => {
      throw new Error(
        `no browser to render with: ${String(failure).slice(0, 200)}\ninstall one: npx playwright install chromium-headless-shell`,
      )
    })
  try {
    for (const data of script.data) {
      for (const taken of script.takes) {
        const question = questions.find(each => each.id === taken.question)
        if (question === undefined) throw new Error(`the take names a question that is not there: ${taken.question}`)
        const context = await browser.newContext({
          viewport: script.viewport,
          deviceScaleFactor: script.scale ?? 1,
          reducedMotion: 'reduce',
          locale: 'en-US',
          timezoneId: 'UTC',
          colorScheme: 'light',
        })
        const page = await context.newPage()
        page.setDefaultTimeout(60_000)
        say('take', data.id, taken.question, 'opening')
        await shown(page, given['base-url'] + filled(taken.open, data), [...(script.enter ?? []), ...(taken.enter ?? [])], script)
        let context2 = null
        let page2 = null
        if (taken.open2 !== undefined) {
          context2 = await browser.newContext({
            viewport: script.viewport,
            deviceScaleFactor: script.scale ?? 1,
            reducedMotion: 'reduce',
            locale: 'en-US',
            timezoneId: 'UTC',
            colorScheme: 'light',
          })
          page2 = await context2.newPage()
          page2.setDefaultTimeout(60_000)
          const base2 = taken.base_url2 ?? script.base_url2 ?? given['base-url-2'] ?? given['base-url']
          await shown(page2, base2 + filled(taken.open2, data), [...(script.enter2 ?? []), ...(taken.enter2 ?? [])], script)
        }
        await checked(page, question, data)
        const seed = seedOf(`${about.id}/${data.id}/${question.id}`)
        say('take', data.id, taken.question, 'shown')
        const made = await take({ page, page2, script, data, taken, question, seed, frame, given })
        say('take', data.id, taken.question, 'recorded')
        const into = join(given.out, 'takes', data.id, question.id)
        mkdirSync(into, { recursive: true })
        writeFileSync(join(into, 'clip.txt'), made.clip)
        writeFileSync(join(into, 'take.json'), `${JSON.stringify(made.take, null, 2)}\n`)
        if (context2 !== null) await context2.close()
        await context.close()
      }
    }
  } finally {
    await browser.close()
  }
  const files = Object.fromEntries(
    filesUnder(given.out)
      .map(at => relative(given.out, at))
      .filter(name => name !== 'manifest.json')
      .sort()
      .map(name => [name, sha256(readFileSync(join(given.out, name)))]),
  )
  const recording = sha256(Object.entries(files).map(([name, hash]) => `${hash}  ${name}\n`).join(''))
  const manifest = {
    scenario: about.id,
    version: about.version,
    image: given.image,
    script: sha256(readFileSync(join(given.scenario, 'script.json'))),
    questions: sha256(readFileSync(join(given.scenario, 'questions.json'))),
    recording,
    files,
  }
  writeFileSync(join(given.out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  console.log(`recording ${recording} takes ${script.data.length * script.takes.length} files ${Object.keys(files).length}`)
}

await main()
