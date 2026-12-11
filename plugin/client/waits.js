// What the device is waiting for, against what the call says the agent asked for. The server is the authority on
// what was asked; the page holds what it has told the device, and tells it the difference.

/** Nothing told to the device yet. */
export const NONE = Object.freeze(new Map())

/**
 * The difference between what the device has been told and what the call is waiting for.
 *
 * `set` are the ones to tell it about, `stop` the ones to take back. A watch whose length changed is set again:
 * the device replaces one of the same number, so the newer length counts. One that is already over is never set
 * again, however long the server goes on listing it — a watch happens once, and twice would wake the agent twice.
 */
export function difference(told, asked) {
  const wanted = new Map(asked.map(one => [one.id, one.stillSeconds]))
  const set = asked.filter(one => {
    const held = told.get(one.id)
    return held === undefined || (held.state === 'told' && held.stillSeconds !== one.stillSeconds)
  })
  const stop = [...told.entries()]
    .filter(([id, held]) => held.state === 'told' && !wanted.has(id))
    .map(([id]) => id)
  return { set, stop }
}

/** What the device has been told, after that difference was told to it, and after the server dropped the rest. */
export function after(told, { set, stop }, asked = undefined) {
  const now = new Map(told)
  for (const id of stop) now.delete(id)
  for (const one of set) now.set(one.id, { stillSeconds: one.stillSeconds, state: 'told' })
  if (asked !== undefined) {
    const wanted = new Set(asked.map(one => one.id))
    // One that is over and that the server no longer lists is finished with: nothing holds it any more.
    for (const [id, held] of now) if (held.state === 'over' && !wanted.has(id)) now.delete(id)
  }
  return now
}

/** One of these is over — it happened, or its window closed. It is remembered, so it is never set again. */
export function over(told, id) {
  const now = new Map(told)
  const held = now.get(id)
  if (held !== undefined) now.set(id, { ...held, state: 'over' })
  return now
}

/** Whether the device is waiting for this one right now. */
export function waiting(told, id) {
  return told.get(id)?.state === 'told'
}

/**
 * What is owed to the agent when the device answers one of these.
 *
 * `now` hands a note over at once, which is the whole point of asking to be told. `later` is owed all the same
 * but is not urgent, so it rides with the next thing said. `nothing` is for the one the agent took back itself,
 * and for one replaced by another under the same number: it knows, and a note would only repeat it.
 */
export function owed(effect) {
  if (effect.kind === 'watch-hit') return 'now'
  if (effect.kind === 'watch-gone' && effect.why === 'ended') return 'later'
  return 'nothing'
}
