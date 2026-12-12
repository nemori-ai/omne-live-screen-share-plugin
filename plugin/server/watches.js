// What a call is waiting for: the agent asks to be told when a window stops changing, and this is where that
// sits until the page picks it up. The device judges the cheap signal; whether the stillness means the thing the
// person asked about is finished is for whoever reads the entry to say.
import { done, validCall } from './timeline.js'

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

/** Where the agent pointed, waiting for the page to draw it. One at a time: a second one replaces the first. */
const pointKey = call => `calls/${call}/point`

const fraction = value => Number.isFinite(value) && value >= 0 && value <= 1

/**
 * Points at a place in the shared window.
 *
 * The place is a fraction of the window from its top left, as the pictures show it. A place outside the window
 * is refused rather than moved to the edge: a mark in the wrong place points the person at the wrong thing.
 */
export async function pointSet(storage, { call, x, y, words }) {
  if (!validCall(call)) return { set: false, why: 'invalid: call is the number of this call' }
  if (!fraction(x) || !fraction(y))
    return { set: false, why: 'invalid: x and y are fractions of the window, from 0 to 1' }
  const at = { x, y, words: String(words ?? '').slice(0, POINT_WORDS) }
  done(await storage.put({ key: pointKey(call), value: at }), 'point at a place in the window')
  return { set: true, at }
}

/** The most of the agent's own words a mark carries: a label, not a sentence the person must read. */
export const POINT_WORDS = 40

/**
 * A place as the page is told it: thousandths of the window, whole numbers.
 *
 * The rule the answer goes through lets only whole numbers through, and an answer that breaks its rule never
 * leaves the host: the page would get nothing, and the place, taken away as it was read, would be gone.
 */
export const PLACE_PARTS = 1000
export const placeTold = at => ({
  x: Math.round(at.x * PLACE_PARTS),
  y: Math.round(at.y * PLACE_PARTS),
  words: at.words,
})

/** What is waiting to be drawn, taken away as it is read: the page draws each place once. */
export async function pointTaken(storage, call) {
  if (!validCall(call)) return undefined
  const answer = done(await storage.get({ key: pointKey(call) }), 'read where to point')
  if (answer.found !== true) return undefined
  done(await storage.put({ key: pointKey(call), value: null }), 'take away where to point')
  return answer.value ?? undefined
}

/** Whether the agent has asked the person to show it a window, waiting for the page to put the picker up. */
const askKey = call => `calls/${call}/asked`

/** Asks the person to pick a window for it to watch. Asking twice before the page reads it asks once. */
export async function askSet(storage, { call }) {
  if (!validCall(call)) return { set: false, why: 'invalid: call is the number of this call' }
  done(await storage.put({ key: askKey(call), value: true }), 'ask the person for a window')
  return { set: true }
}

/** Whether to put the picker up, taken away as it is read: the person is asked once for each asking. */
export async function askTaken(storage, call) {
  if (!validCall(call)) return false
  const answer = done(await storage.get({ key: askKey(call) }), 'read whether to ask')
  if (answer.found !== true || answer.value !== true) return false
  done(await storage.put({ key: askKey(call), value: false }), 'take away the asking')
  return true
}
