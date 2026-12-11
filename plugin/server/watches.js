// What a call is waiting for: the agent asks to be told when a window stops changing, and this is where that
// sits until the page picks it up. The device judges the cheap signal; whether the stillness means the thing the
// person asked about is finished is for whoever reads the entry to say.
import { done, validCall } from './timeline.js'

/** The shortest and longest stillness worth waiting for: under a second is noise, over an hour is not a call. */
export const LEAST_SECONDS = 1
export const MOST_SECONDS = 3600

const key = call => `calls/${call}/watches`
const empty = { next: 1, watching: [] }

const seconds = value => Number.isFinite(value) && value >= LEAST_SECONDS && value <= MOST_SECONDS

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
      why: `invalid: hold still for ${LEAST_SECONDS} to ${MOST_SECONDS} seconds, not ${String(stillSeconds)}`,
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
