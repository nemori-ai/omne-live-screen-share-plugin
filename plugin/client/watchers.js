// Several windows watched at once. Each lend has a state of its own, stepped by the loop of one window; this
// holds the collection and gives each event to the lend it is about. A lend leaves when its own loop is over.
import { SHUT, saying, stepped } from './watching.js'

/** Nothing is watched. */
export const NONE = Object.freeze({ ones: Object.freeze([]), asking: false })

/** The windows watched now, in the order they were lent. */
export const watched = state => state.ones.filter(one => one.kind === 'watching' || one.kind === 'paused')

const over = one => one.kind === 'over' || one.kind === 'shut'

/** The lend an event is about; `undefined` when it is about the collection as a whole. */
const about = event => event.lend

/** One lend stepped, with the effects it gives and whether it is still held. */
function moved(one, event) {
  const after = stepped(one, event)
  return { one: after.state, effects: after.effects }
}

/**
 * A step of the collection. Events of the loop of one window carry `lend`; `start`, `tick` and a `stop` with no
 * lend are about them all. A `lent` opens a new one; an event about a lend not held changes nothing.
 */
export function stepping(state, event) {
  if (event.kind === 'start') {
    const asked = stepped(SHUT, event)
    return { state: { ...state, asking: true }, effects: asked.effects }
  }
  if (event.kind === 'lent') {
    if (event.lend === undefined) return { state: { ...state, asking: false }, effects: [] }
    const made = stepped({ kind: 'asking' }, event)
    return { state: { ones: [...state.ones, made.state], asking: false }, effects: made.effects }
  }
  if (event.kind === 'stop' && about(event) === undefined) {
    const effects = state.ones.flatMap(one => moved(one, event).effects)
    return { state: NONE, effects }
  }
  if (event.kind === 'tick') {
    const stepped_ = state.ones.map(one => moved(one, event))
    return {
      state: { ...state, ones: stepped_.map(each => each.one).filter(one => !over(one)) },
      effects: stepped_.flatMap(each => each.effects),
    }
  }
  const at = state.ones.findIndex(one => one.lend === about(event))
  if (at < 0) return { state, effects: [] }
  const after = moved(state.ones[at], event)
  const ones = [...state.ones]
  if (over(after.one)) ones.splice(at, 1)
  else ones[at] = after.one
  return { state: { ...state, ones }, effects: after.effects }
}

/**
 * What the person should be told of them all. A window being watched is the normal state and says nothing; only
 * the ones that are paused, or waiting to be picked, have a sentence, and it is named when there are several.
 */
export function telling(state) {
  const said = state.ones
    .filter(one => one.kind !== 'watching')
    .map(one => {
      const words = saying(one)
      if (words === '') return ''
      return one.window === undefined || state.ones.length < 2 ? words : `${one.window.title}：${words}`
    })
    .filter(Boolean)
  return said.join('；')
}
