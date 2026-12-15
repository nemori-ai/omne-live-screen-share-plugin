// The tools the agent behind the call uses on the timeline: two that read it, and one that waits on it. The
// reading ones give words and references to pictures the host's media store keeps, never bytes.
import { flipped, isBlind, known, looked, seen, validCall, viewsOf } from './timeline.js'
import {
  LEAST_SECONDS,
  MOST_SECONDS,
  askSet,
  pointSet,
  watchSet,
  watchStop,
  watchesOf,
} from './watches.js'

const MOST = 8

/** What both tools answer to a number that is no number and to a number of no call: the same, so a number cannot be found by trying. */
export const NO_TIMELINE = 'no timeline of that number. The number is in the [screen] line of the notes of this call.'
export const BLIND_TIMELINE =
  'the shared window is not visible right now (paused or closed): do not answer from earlier screens.'
const NO_RING = 'no ring was drawn on this screen: the pointer did not rest on it while the person spoke.'
const NO_NEAR = 'no close-up was made of this screen: the pointer did not rest on it while the person spoke.'
const NUMBERS = 'screen and to_screen are whole numbers from 1, and to_screen is not before screen.'
const SECONDS = 'from_seconds and to_seconds are times on the call clock, in seconds.'

const words = text => ({ content: [{ kind: 'text', text }] })
const whole = value => Number.isSafeInteger(value) && value >= 1

/** Which picture of a screen goes back for what was asked, and what to say when it is not the one asked for. */
export function chosen(record, views, { view, pointer }) {
  if (view === 'close-up')
    return views.closeUp === undefined
      ? { ref: views.marked ?? record.ref, says: NO_NEAR }
      : { ref: views.closeUp, says: '' }
  if (pointer !== true) return { ref: record.ref, says: '' }
  return views.marked === undefined ? { ref: record.ref, says: NO_RING } : { ref: views.marked, says: '' }
}

/** The size of a screen's picture, as a note says it after the screen; nothing when it was not recorded. */
export const sized = ({ width, height }) =>
  width === undefined || height === undefined ? '' : ` (${String(width)}×${String(height)} pixels)`

const also = views =>
  [views.marked === undefined ? '' : 'ring', views.closeUp === undefined ? '' : 'close-up'].filter(Boolean).join(', ')

async function history(input, { ports }) {
  const { timeline, from_seconds: from, to_seconds: to } = input
  if (!(await known(ports.storage, timeline))) return words(NO_TIMELINE)
  if (await isBlind(ports.storage, timeline)) return words(BLIND_TIMELINE)
  const seconds = value => value === undefined || (typeof value === 'number' && Number.isFinite(value))
  if (!seconds(from) || !seconds(to)) return words(SECONDS)
  const stretch = {
    ...(from === undefined ? {} : { from: Math.round(from * 1000) }),
    ...(to === undefined ? {} : { to: Math.round(to * 1000) }),
  }
  const { screens } = await flipped(ports.storage, { call: timeline, ...stretch })
  if (screens.length === 0) return words('no screen in that stretch.')
  const lines = []
  for (const one of screens) {
    const more = also(await viewsOf(ports.storage, timeline, one.screen))
    lines.push(more === '' ? one.line : `${one.line} (also kept: ${more})`)
  }
  return words([`${screens.length} ${screens.length === 1 ? 'screen' : 'screens'}, oldest first:`, ...lines].join('\n'))
}

async function picture(input, { ports }) {
  const { timeline, screen, to_screen: last = screen, view, pointer } = input
  if (!validCall(timeline) || !(await known(ports.storage, timeline))) return words(NO_TIMELINE)
  if (await isBlind(ports.storage, timeline)) return words(BLIND_TIMELINE)
  if (!whole(screen) || !whole(last) || last < screen) return words(NUMBERS)
  if (view !== undefined && view !== 'whole' && view !== 'close-up') return words('view is whole or close-up.')
  const many = last - screen + 1
  if (many > MOST) return words(`screens ${screen} to ${last} are ${many} screens: ask for at most ${MOST} at once.`)
  const content = []
  for (let number = screen; number <= last; number += 1) {
    const found = await looked(ports.storage, { call: timeline, screen: number })
    if (found.found !== true) {
      content.push({ kind: 'text', text: `screen #${number} is not on this timeline.` })
      continue
    }
    const { ref, says } = chosen(found.screen, await viewsOf(ports.storage, timeline, number), { view, pointer })
    // The whole window in its own pixels is what a place is pointed at in; a close-up is another picture.
    const line = view === 'close-up' ? found.screen.line : `${found.screen.line}${sized(found.screen)}`
    content.push({ kind: 'text', text: says === '' ? line : `${line}\n${says}` })
    content.push({ kind: 'image', ref })
  }
  return { content }
}

const timeline = { type: 'string', description: 'The timeline number from the [screen] line of a note of this call.' }

/**
 * Waits for a window to stop changing, or stops waiting.
 *
 * What the device can see is that the window stopped changing. Whether that means the thing the person asked
 * about is finished is for whoever reads the note to say, so this says what it will tell and no more.
 */
async function wait({ timeline: call, seconds, stop }, { ports }) {
  if (!validCall(call) || !(await known(ports.storage, call))) return words(NO_TIMELINE)
  if (stop !== undefined) {
    const answer = await watchStop(ports.storage, { call, id: stop })
    return words(
      answer.stopped === true
        ? `Not waiting for ${String(stop)} any more.`
        : `Nothing of this call is waiting under ${String(stop)}. ${left(await watchesOf(ports.storage, call))}`,
    )
  }
  const answer = await watchSet(ports.storage, { call, stillSeconds: seconds })
  if (answer.set !== true) return words(answer.why)
  return words(
    `Waiting as ${String(answer.id)}: when the shared window has shown the same screen for ${String(seconds)} seconds, ` +
      'a note of this call will say so, and it will reach you then. Nothing is being looked at meanwhile. ' +
      `To stop waiting, give stop: ${String(answer.id)}.`,
  )
}

/**
 * Points at a place in the window the person is sharing, so they see which thing is meant.
 *
 * The place is in pixels of the picture of a screen, from its top left: models read pixels off a picture well
 * and fractions of it badly — one of seven put every place a quarter of the window to the right. Nothing is
 * looked at to do this; it only draws.
 */
async function here({ timeline: call, screen, x, y, words: label }, { ports }) {
  if (!validCall(call) || !(await known(ports.storage, call))) return words(NO_TIMELINE)
  const on = await seen(ports.storage, { call, screen: whole(screen) ? screen : undefined })
  const { width, height } = on
  if (width === undefined || height === undefined)
    return words(`The size of the picture of screen #${String(on.screen)} was not recorded, so no place on it can be marked. Say where it is in words.`)
  const inside = (value, most) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= most
  if (!inside(x, width) || !inside(y, height))
    return words(
      `x is from 0 to ${String(width)} and y from 0 to ${String(height)}: the picture of screen #${String(on.screen)} is ${String(width)}×${String(height)} pixels, counted from its top left.`,
    )
  const answer = await pointSet(ports.storage, { call, screen: on.screen, x: x / width, y: y / height, words: label })
  if (answer.set !== true) return words(answer.why)
  return words(
    `Marked on screen #${String(on.screen)}. The person sees a ring there for a few seconds${answer.at.words === '' ? '' : `, labelled ${answer.at.words}`}. ` +
      'If it could not be drawn, a note of this call will say so. Say what you mean as well: they may be looking elsewhere.',
  )
}

/**
 * Asks the person to show it a window.
 *
 * It cannot pick one: the person picks, on their own screen, and may pick nothing. So this says it asked and
 * no more, and tells the agent to say out loud what it wants to see — a picker with no reason is a puzzle.
 */
async function ask({ timeline: call }, { ports }) {
  if (!validCall(call) || !(await known(ports.storage, call))) return words(NO_TIMELINE)
  const answer = await askSet(ports.storage, { call })
  if (answer.set !== true) return words(answer.why)
  return words(
    'Asked. The person is shown their own screen to click a window on, and may click none. Say out loud what ' +
      'you want to see and why: a picker with no reason is a puzzle. You will know they picked when a note of ' +
      'this call names the window.',
  )
}

/** What a call is still waiting for, for a reply that has to name them. */
function left(watching) {
  return watching.length === 0
    ? 'It is waiting for nothing.'
    : `It is waiting for ${watching.map(one => `${String(one.id)} (${String(one.stillSeconds)}s)`).join(', ')}.`
}

export function tools() {
  return {
    tools: {
      history: {
        summary:
          'Lists, as text, the screens the window the person shared in this call showed: when, which window, one line each.',
        params: {
          type: 'object',
          properties: {
            timeline,
            from_seconds: { type: 'number', description: 'Only screens shown from this time on the call clock. Omit for all.' },
            to_seconds: { type: 'number', description: 'Only screens shown up to this time on the call clock.' },
          },
          required: ['timeline'],
        },
        effect: 'read',
        run: history,
      },
      picture: {
        summary:
          'Gives the picture of a screen the window the person shared showed in this call, by its screen number; up to 8 screens at once.',
        params: {
          type: 'object',
          properties: {
            timeline,
            screen: { type: 'number', description: 'The screen number, as a note or the history gives it: #3 is 3.' },
            to_screen: { type: 'number', description: 'The last screen number, for several in a row. Omit for one.' },
            view: {
              type: 'string',
              enum: ['whole', 'close-up'],
              description: 'whole (default) is the window; close-up is the part around where the pointer last rested, at full size.',
            },
            pointer: { type: 'boolean', description: 'true for the whole window with a ring where the pointer rested.' },
          },
          required: ['timeline', 'screen'],
        },
        effect: 'read',
        modalities: ['image'],
        run: picture,
      },
      ask: {
        summary:
          'Asks the person to show you a window of their screen — for "could you show me that?". They pick, on their own screen, and may pick none.',
        params: { type: 'object', properties: { timeline }, required: ['timeline'] },
        effect: 'write',
        run: ask,
      },
      here: {
        summary:
          'Draws a ring on the person\u2019s own screen, in the window they shared, where you say — for "that button, there". It only draws; it looks at nothing.',
        params: {
          type: 'object',
          properties: {
            timeline,
            screen: {
              type: 'number',
              description: 'The screen number whose picture the place is read off, from a note of this call. Left out, the newest screen.',
            },
            x: { type: 'number', description: 'Pixels from the left edge of that picture. A note and the picture tool say how many pixels wide it is.' },
            y: { type: 'number', description: 'Pixels from the top edge of that picture.' },
            words: { type: 'string', description: 'A short label for the place, a few words at most. Omit for a ring with no words.' },
          },
          required: ['timeline', 'x', 'y'],
        },
        effect: 'write',
        run: here,
      },
      wait: {
        summary:
          'Tells you when the window the person shared stops changing for a while — for "let me know when this finishes". It says the window went still; whether that is the thing finishing is yours to judge.',
        params: {
          type: 'object',
          properties: {
            timeline,
            seconds: {
              type: 'integer',
              description: `How long the window must hold still, a whole number of seconds from ${String(LEAST_SECONDS)} to ${String(MOST_SECONDS)}. A build that prints as it goes needs more than one that is quiet.`,
            },
            stop: { type: 'number', description: 'Stop waiting for this one, by the number this tool gave. Omit to start waiting.' },
          },
          required: ['timeline'],
        },
        effect: 'write',
        run: wait,
      },
    },
  }
}
