// The one line above the composer of a session. It says what this plugin is doing for that call and what it
// has used. While nothing has been watched it says nothing: a quiet state writes no words.

import { watchedIn, whenWatchedChanges } from './watched.js'

const KB = 1000
const MB = 1000 * 1000

/** Bytes as a person reads them: whole kilobytes, or one decimal of a megabyte. */
function size(bytes) {
  if (bytes >= MB) return `${(bytes / MB).toFixed(1)} MB`
  return `${String(Math.max(1, Math.round(bytes / KB)))} KB`
}

const used = ({ screens, entries, bytes }) =>
  `${String(screens)} 屏，交出 ${String(entries)} 次，共 ${size(bytes)}`

/** The presets that cost more than the default are named beside the line, so the person sees which is on. */
const NAMED = { full: '（准）', prime: '（精）' }

/** What the line says, or nothing. `state` is shut, in-call, watching or blind; `preset` is lean, full or prime. */
export function lineOf({ state, tally, preset }) {
  const nothing = tally.screens === 0 && tally.pictures === 0 && tally.entries === 0
  if (state === 'watching')
    return nothing
      ? '看着这个窗口，还没留下画面'
      : `看着这个窗口${NAMED[preset] ?? ''}：${used(tally)}`
  if (state === 'blind') return nothing ? '看不了这个窗口' : `看不了这个窗口：${used(tally)}`
  if (state === 'idle') return nothing ? '' : `这一通看了 ${used(tally)}`
  return ''
}

/** How often the line asks its own server side what this call has used. */
const EVERY_MS = 4000

export function dock({ React, ports }) {
  const mine = ports['screen-share/v1']

  function Line({ session }) {
    const [said, setSaid] = React.useState('')
    React.useEffect(() => {
      let live = true
      const read = async () => {
        const now = watchedIn(session)
        if (!live) return
        if (now === undefined) {
          setSaid('')
          return
        }
        // The protocol can reach the application a moment after this line; until it does there is nothing to say.
        if (typeof mine.watching !== 'function') return
        const answer = await mine.watching({ call: now.call })
        if (!live || answer?.outcome !== 'succeeded') return
        const { preset, ...tally } = answer.body
        setSaid(lineOf({ state: now.state, tally, preset }))
      }
      // What this line cannot read, it does not say; it never shows the person a failure of its own reading.
      const ask = () => void read().catch(() => undefined)
      ask()
      const beat = setInterval(ask, EVERY_MS)
      const unsubscribe = whenWatchedChanges(ask)
      return () => {
        live = false
        clearInterval(beat)
        unsubscribe()
      }
    }, [session])
    // A quiet state writes no words.
    return said === '' ? null : React.createElement('p', { 'data-screen': 'dock' }, said)
  }

  return {
    id: 'screen-share',
    order: 55,
    anchor: 'session.dock',
    render: ({ subject }) => React.createElement(Line, { session: subject }),
  }
}
