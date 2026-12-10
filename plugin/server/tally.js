// What one call used, as this plugin's own server side counts it. It counts only what it did itself: the
// screens it kept, the pictures it made for a sentence, the entries the call took, and the bytes of those
// pictures. What they cost is not here: the price of a call is the host's to tell, and no port gives it.
import { done, validCall } from './timeline.js'

/** What is counted, and the name of its count: the plural of a kind is written, not made. */
const KINDS = { screen: 'screens', picture: 'pictures', entry: 'entries' }
export const NOTHING = Object.freeze({ screens: 0, pictures: 0, entries: 0, bytes: 0 })

const key = call => `calls/${call}/tally`
const whole = value => Number.isSafeInteger(value) && value >= 0

/** Counts one thing of a call. A kind that is none, or bytes that are no number, counts nothing. */
export async function counted(storage, { call, of, bytes = 0 }) {
  const name = Object.hasOwn(KINDS, of) ? KINDS[of] : undefined
  if (!validCall(call) || name === undefined || !whole(bytes)) return NOTHING
  const was = await tallyOf(storage, call)
  const now = { ...was, [name]: was[name] + 1, bytes: was.bytes + bytes }
  done(await storage.put({ key: key(call), value: now }), 'count what a call used')
  return now
}

/** What a call used so far; a call nobody watched in used nothing. */
export async function tallyOf(storage, call) {
  if (!validCall(call)) return { ...NOTHING }
  const answer = done(await storage.get({ key: key(call) }), 'read what a call used')
  return answer.found === true ? { ...NOTHING, ...answer.value } : { ...NOTHING }
}
