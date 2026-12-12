// What a call is waiting for: the agent asks to be told when a window stops changing, and this is where that
// sits until the page picks it up. The device judges the cheap signal; whether the stillness means the thing the
// person asked about is finished is for whoever reads the entry to say.
import { done, flipped, validCall } from './timeline.js'

/** The shortest and longest stillness worth waiting for: under a second is noise, over an hour is not a call. */
export const LEAST_SECONDS = 1
export const MOST_SECONDS = 3600

const key = call => `calls/${call}/watches`
const empty = { next: 1, watching: [] }

// Whole seconds: the page is told this number through a rule that lets only whole numbers through.
const seconds = value => Number.isInteger(value) && value >= LEAST_SECONDS && value <= MOST_SECONDS

/** Everything this call is waiting for, oldest first. A call nobody waited in waits for nothing. */
export async function watchesOf(storage, call) {
  if (!validCall(call)) return []
  const answer = done(await storage.get({ key: key(call) }), 'read what a call waits for')
  return answer.found === true ? [...(answer.value.watching ?? [])] : []
}

async function held(storage, call) {
  const answer = done(await storage.get({ key: key(call) }), 'read what a call waits for')
  return answer.found === true ? { ...empty, ...answer.value } : { ...empty }
}

/**
 * Waits for a window of this call to stop changing for this long.
 *
 * The number is this call's own and goes up; the page gives it to the device as it is. A length outside what is
 * worth waiting for is refused rather than rounded, so nobody is told their hour became a minute.
 */
export async function watchSet(storage, { call, stillSeconds }) {
  if (!validCall(call)) return { set: false, why: 'invalid: call is the number of this call' }
  if (!seconds(stillSeconds))
    return {
      set: false,
      why: `invalid: hold still for a whole number of seconds from ${LEAST_SECONDS} to ${MOST_SECONDS}, not ${String(stillSeconds)}`,
    }
  const was = await held(storage, call)
  const id = was.next
  const now = {
    next: id + 1,
    watching: [...was.watching, { id, stillSeconds, state: 'waiting' }],
  }
  done(await storage.put({ key: key(call), value: now }), 'wait for a window to hold still')
  return { set: true, id, watching: now.watching }
}

/** Stops waiting for one. Stopping what was never set, or was already over, says so rather than pretending. */
export async function watchStop(storage, { call, id }) {
  if (!validCall(call)) return { stopped: false, why: 'invalid: call is the number of this call' }
  const was = await held(storage, call)
  if (!was.watching.some(one => one.id === id)) return { stopped: false, why: 'not waiting for that' }
  const now = { ...was, watching: was.watching.filter(one => one.id !== id) }
  done(await storage.put({ key: key(call), value: now }), 'stop waiting for a window')
  return { stopped: true, watching: now.watching }
}

/**
 * Something the agent asked the page to do, kept until the page says it did it.
 *
 * Reading does not take it away. Two parts of the page read what a call is waiting for (the tab, and the line
 * above the composer) and only one of them acts on it; an answer can also be lost on its way. So each thing
 * asked has a number, the part that did it says which, and only that one is taken away.
 */
function asked(kind) {
  const key = call => `calls/${call}/${kind}`
  const held = async (storage, call) => {
    const answer = done(await storage.get({ key: key(call) }), `read the ${kind} of a call`)
    return answer.found === true && typeof answer.value?.next === 'number' ? answer.value : { next: 1, waiting: null }
  }
  return {
    /** Keeps `value` as the one thing waiting, in place of any before it; answers its number. */
    async set(storage, call, value) {
      const was = await held(storage, call)
      const waiting = { id: was.next, value }
      done(await storage.put({ key: key(call), value: { next: was.next + 1, waiting } }), `keep the ${kind} of a call`)
      return waiting.id
    },
    /** What is waiting, with its number; nothing when nothing is. */
    async of(storage, call) {
      return (await held(storage, call)).waiting ?? undefined
    },
    /** Takes away the one of this number. Another number, or nothing waiting, takes nothing. */
    async done(storage, call, id) {
      const was = await held(storage, call)
      if (was.waiting?.id !== id) return false
      done(await storage.put({ key: key(call), value: { next: was.next, waiting: null } }), `take away the ${kind} of a call`)
      return true
    },
  }
}

/** Where the agent pointed, waiting for the page to draw it. One at a time: a second one replaces the first. */
const points = asked('point')

const fraction = value => Number.isFinite(value) && value >= 0 && value <= 1

/** The window this place was read off: the screen it names, else the newest one kept; none when none was. */
async function windowOf(storage, call, screen) {
  const { screens } = await flipped(storage, { call })
  const seen = screens.find(one => one.screen === screen) ?? screens.at(-1)
  return typeof seen?.stream === 'number' ? seen.stream : undefined
}

/**
 * Points at a place in the shared window.
 *
 * The place is a fraction of the window from its top left, as the pictures show it. A place outside the window
 * is refused rather than moved to the edge: a mark in the wrong place points the person at the wrong thing.
 * It carries the window it was read off, so the page draws it on that window rather than on whichever one it
 * happens to show last.
 */
export async function pointSet(storage, { call, screen, x, y, words }) {
  if (!validCall(call)) return { set: false, why: 'invalid: call is the number of this call' }
  if (!fraction(x) || !fraction(y))
    return { set: false, why: 'invalid: x and y are fractions of the window, from 0 to 1' }
  const stream = await windowOf(storage, call, screen)
  const place = {
    ...(stream === undefined ? {} : { stream }),
    x,
    y,
    words: String(words ?? '').slice(0, POINT_WORDS),
  }
  const id = await points.set(storage, call, place)
  return { set: true, at: { id, ...place } }
}

/** The most of the agent's own words a mark carries: a label, not a sentence the person must read. */
export const POINT_WORDS = 40

/**
 * A place as the page is told it: thousandths of the window, whole numbers.
 *
 * The rule the answer goes through lets only whole numbers through, and an answer that breaks its rule never
 * leaves the host: the page would get nothing.
 */
export const PLACE_PARTS = 1000
export const placeTold = at => ({
  id: at.id,
  ...(at.stream === undefined ? {} : { stream: at.stream }),
  x: Math.round(at.x * PLACE_PARTS),
  y: Math.round(at.y * PLACE_PARTS),
  words: at.words,
})

/** The place waiting to be drawn, with its number; nothing when none is. */
export async function pointOf(storage, call) {
  if (!validCall(call)) return undefined
  const waiting = await points.of(storage, call)
  return waiting === undefined ? undefined : { id: waiting.id, ...waiting.value }
}

/** The page drew the place of this number: it is taken away, so it is drawn once. */
export async function pointDrawn(storage, { call, id }) {
  return validCall(call) && points.done(storage, call, id)
}

/** The agent asking the person to show it a window, waiting for the page to put the picker up. */
const askings = asked('asked')

/** Asks the person to pick a window for it to watch. Asking twice before the page acts asks once. */
export async function askSet(storage, { call }) {
  if (!validCall(call)) return { set: false, why: 'invalid: call is the number of this call' }
  await askings.set(storage, call, true)
  return { set: true }
}

/** The number of the asking that is waiting; nothing when none is. */
export async function askOf(storage, call) {
  return validCall(call) ? (await askings.of(storage, call))?.id : undefined
}

/** The page put the picker up for the asking of this number: the person is asked once for each asking. */
export async function askShown(storage, { call, id }) {
  return validCall(call) && askings.done(storage, call, id)
}
