// What one card of the monitor says. The monitor answers what is being watched right now; the ledger below it
// answers what has happened. Nothing here draws: it is given a window and the picture in hand, and says what the
// card holds, so each state can be read on its own.
import { whyWatching } from './words.js'

/**
 * One card. `picture` is where the latest frame of this window can be read, or nothing while none has come.
 * `look` is `live` while frames keep coming and `still` once they have stopped; `said` is empty while all is
 * well, since a window being watched is the normal state and the normal state says nothing.
 */
export function shown(one, picture) {
  const title = one.window?.title === '' || one.window?.title === undefined ? (one.window?.app ?? '') : one.window.title
  const live = one.kind === 'watching'
  return {
    title,
    picture: picture ?? null,
    look: live ? 'live' : 'still',
    said: live ? (picture === undefined ? '等第一帧' : '') : whyWatching(one.why),
  }
}
