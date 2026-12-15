// The timeline of a call: the screens the device kept, in order, held by the number of the call.
// It needs only a store that gets, puts and lists by key, as the host's `storage` port does.
//
// A call is named by a number the device made up: 128 random bits as thirty-two hex digits. Whoever reads must
// give it. A number that is malformed and a call that never was answer the same, so a number cannot be found by
// trying.

const CALL = /^[0-9a-f]{32}$/u
const DIGITS = 9
const PAGE = 100

export const validCall = call => typeof call === 'string' && CALL.test(call)

const prefixOf = call => `calls/${call}/screens/`
// Padded, so the order of the keys is the order of the numbers.
const keyOf = (call, screen) => `${prefixOf(call)}${String(screen).padStart(DIGITS, '0')}`
const validScreen = screen => Number.isSafeInteger(screen) && screen >= 1 && String(screen).length <= DIGITS

/** What a port answered, or a failure that says why it did not: a store that cannot answer is not an empty call. */
export function done(answer, what) {
  if (answer?.outcome === 'done') return answer.value
  throw new Error(`the store could not ${what}: ${answer?.reason ?? answer?.outcome ?? 'no answer'}`)
}

/** Keeps one screen. The same screen sent again is the same record. */
export async function kept(storage, { call, screen, stream, since, keptAt, line, ref, width, height }) {
  if (!validCall(call) || !validScreen(screen)) return { kept: false }
  // The size of the picture in pixels, when the page could read it: a place is pointed at in those pixels.
  const size = pixels(width) && pixels(height) ? { width, height } : {}
  const value = { screen, stream, since, keptAt, line, ref, ...size }
  done(await storage.put({ key: keyOf(call, screen), value }), 'keep a screen')
  await setBlind(storage, { call, blind: false })
  return { kept: true }
}

const blindKey = call => `calls/${call}/blind`

/** Records whether every watched window of this call is currently blind (paused or closed). */
export async function setBlind(storage, { call, blind }) {
  if (!validCall(call)) return
  if (blind === true) {
    done(await storage.put({ key: blindKey(call), value: true }), 'record blind state')
    return
  }
  if (await isBlind(storage, call)) {
    done(await storage.put({ key: blindKey(call), value: false }), 'record blind state')
  }
}

/** Whether every watched window of this call is currently blind, so earlier screens must not be served as current. */
export async function isBlind(storage, call) {
  if (!validCall(call)) return false
  const answer = done(await storage.get({ key: blindKey(call) }), 'read blind state')
  return answer.found === true && answer.value === true
}

const pixels = value => Number.isSafeInteger(value) && value >= 1

/** The screen a place is read off: the one of this number, else the newest one kept; nothing when none was. */
export async function seen(storage, { call, screen }) {
  const { screens } = await flipped(storage, { call })
  return screens.find(one => one.screen === screen) ?? screens.at(-1)
}

/** One screen of a call by its number. */
export async function looked(storage, { call, screen }) {
  if (!validCall(call) || !validScreen(screen)) return { found: false }
  const answer = done(await storage.get({ key: keyOf(call, screen) }), 'read a screen')
  return answer.found === true ? { found: true, screen: answer.value } : { found: false }
}

/**
 * The screens of a call in the order they were kept; with `from` and `to`, those the window showed in that
 * stretch: each screen shows from its `since` until the next one's.
 */
export async function flipped(storage, { call, from, to }) {
  if (!validCall(call)) return { screens: [] }
  const all = []
  let after = ''
  for (;;) {
    const page = done(await storage.list({ prefix: prefixOf(call), after, limit: PAGE }), 'list the screens')
    for (const entry of page.entries ?? []) {
      const one = done(await storage.get({ key: entry.key }), 'read a screen')
      if (one.found === true) all.push(one.value)
    }
    if (page.next === null || page.next === undefined) break
    after = page.next
  }
  if (from === undefined && to === undefined) return { screens: all }
  const [low, high] = [from ?? 0, to ?? Number.MAX_SAFE_INTEGER]
  const screens = all.filter((one, at) => {
    const until = all[at + 1]?.since ?? Number.MAX_SAFE_INTEGER
    return one.since <= high && until > low
  })
  return { screens }
}

// The other pictures of a kept screen, by what they show: the newest of a kind is the one kept.
const VIEWS = { marked: 'marked', 'close-up': 'closeUp' }
const viewKey = (call, screen, shows) => `calls/${call}/views/${String(screen).padStart(DIGITS, '0')}/${shows}`

/** Keeps a picture of a screen that shows more than the screen as it was kept: rings, or a close-up. */
export async function shown(storage, { call, screen, shows, ref }) {
  if (!validCall(call) || !validScreen(screen) || !Object.hasOwn(VIEWS, shows)) return { kept: false }
  done(await storage.put({ key: viewKey(call, screen, shows), value: ref }), 'keep a picture of a screen')
  return { kept: true }
}

/** The other pictures a screen has: `{ marked?, closeUp? }`, each a reference. */
export async function viewsOf(storage, call, screen) {
  const views = {}
  if (!validCall(call) || !validScreen(screen)) return views
  for (const [shows, name] of Object.entries(VIEWS)) {
    const answer = done(await storage.get({ key: viewKey(call, screen, shows) }), 'read a picture of a screen')
    if (answer.found === true) views[name] = answer.value
  }
  return views
}

/** Whether the timeline of this number has a screen. */
export async function known(storage, call) {
  if (!validCall(call)) return false
  const page = done(await storage.list({ prefix: prefixOf(call), after: '', limit: 1 }), 'list the screens')
  return (page.entries ?? []).length > 0
}
