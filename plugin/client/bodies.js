// The bodies this side sends to its own server side. They are here, not in the tab, so a test can hold each
// one against the operation that receives it: a body that leaves out a field the operation requires, or
// carries one it does not know, is refused by the host before any handler runs, and that refusal reaches no
// log on either side. One such field cost four real calls to find.

import { sizeOf } from './size.js'

/** A screen the kernel kept, to be put on the timeline. */
export const keepBody = ({ call, screen, stream, since, keptAt, line, ref, picture }) => ({
  call,
  screen,
  stream,
  since,
  keptAt,
  line,
  ref,
  // The size is read off the picture's own bytes; a picture it cannot be read off is kept without one.
  ...sizeOf(picture),
})

/** A picture of a kept screen that shows more than the screen as kept. */
export const showBody = ({ call, screen, shows, ref }) => ({ call, screen, shows, ref })

/** One the device answered: it happened, or its window closed. */
export const waitedBody = ({ call, id }) => ({ call, id })

/** What the call is waiting for, what it pointed at, and what it used so far. */
export const watchingBody = ({ call }) => ({ call })

/** One sentence's entry. `wake` and `blind` are sent only when true: the operation makes both optional. */
export const entryBody = ({ call, session, request, text, contents, wake, blind }) => ({
  call,
  session,
  request,
  text,
  contents,
  ...(wake === true ? { wake: true } : {}),
  ...(blind === true ? { blind: true } : {}),
})

/** How many parts of the window the server counts a place in: it tells whole numbers, the device takes fractions. */
const PLACE_PARTS = 1000

/** Where the agent pointed, as the device takes it: fractions of the window, with the number to say back; nothing when it pointed nowhere. */
export function placeOf(body) {
  const [at] = body?.point ?? []
  return at === undefined
    ? undefined
    : {
        id: at.id,
        ...(at.stream === undefined ? {} : { stream: at.stream }),
        x: at.x / PLACE_PARTS,
        y: at.y / PLACE_PARTS,
        words: at.words,
      }
}

/** What this page did of what a reading gave it: the place it drew, or the asking it put the picker up for. */
export const didBody = ({ call, point, asked }) => ({
  call,
  ...(point === undefined ? {} : { point }),
  ...(asked === undefined ? {} : { asked }),
})

/**
 * Which lent window a place is drawn on: the one whose stream the place names, else the newest one.
 *
 * `streams` is what the page holds: each lent window by the number of its stream, in the order they were lent.
 * A place that names a stream no window has any more answers nothing — it is not drawn on another window.
 */
export function windowFor(streams, at) {
  const lent = [...streams]
  if (at.stream === undefined) return lent.at(-1)?.[0]
  return lent.find(([, stream]) => stream === at.stream)?.[0]
}
