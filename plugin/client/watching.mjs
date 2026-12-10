// The loop that asks for frames, as one pure reduction: a state and what happened in, a state and what to do out.
// Nothing here fetches, waits or draws. The page carries the effects out and feeds back what came of them.

/** What the loop is doing. */
export const SHUT = { kind: 'shut' }

/**
 * A step of the loop.
 *
 * `state` is one of:
 * - `{ kind: 'shut' }` — nothing is watched.
 * - `{ kind: 'asking' }` — the person has been asked to pick a window.
 * - `{ kind: 'waiting', lend }` — they were given a lend and have not picked yet.
 * - `{ kind: 'watching', lend, window, inflight }` — a window is watched.
 * - `{ kind: 'paused', lend, window, why }` — the person or the page paused it.
 * - `{ kind: 'over', why }` — it ended, and why.
 *
 * `event` is one of: `{ kind: 'start' }`, `{ kind: 'lent', lend }`, `{ kind: 'settled', answer }`,
 * `{ kind: 'frame', answer }`, `{ kind: 'tick' }`, `{ kind: 'stop' }`.
 */
export function stepped(state, event) {
  if (event.kind === 'stop') {
    const lend = state.lend
    return { state: { kind: 'over', why: 'page-let-go' }, effects: lend === undefined ? [] : [{ kind: 'release', lend }] }
  }
  switch (state.kind) {
    case 'shut':
    case 'over':
      return event.kind === 'start'
        ? { state: { kind: 'asking' }, effects: [{ kind: 'ask' }] }
        : { state, effects: [] }
    case 'asking':
      if (event.kind !== 'lent') return { state, effects: [] }
      return event.lend === undefined
        ? { state: { kind: 'over', why: event.why ?? 'not-lent' }, effects: [] }
        : { state: { kind: 'waiting', lend: event.lend }, effects: [{ kind: 'settle', lend: event.lend }] }
    case 'waiting': {
      if (event.kind !== 'settled') return { state, effects: [] }
      const answer = event.answer ?? {}
      if (answer.kind !== 'watching' && answer.kind !== 'paused')
        return { state: { kind: 'over', why: answer.why ?? answer.kind ?? 'ended' }, effects: [] }
      const window = { app: answer.app ?? '', title: answer.title ?? '' }
      const effects = [{ kind: 'opened', lend: state.lend, window }, { kind: 'take', lend: state.lend }]
      if (answer.more === true) effects.push({ kind: 'ask' })
      return { state: { kind: 'watching', lend: state.lend, window, inflight: true }, effects }
    }
    case 'watching': {
      if (event.kind === 'tick')
        return state.inflight
          ? { state, effects: [] }
          : { state: { ...state, inflight: true }, effects: [{ kind: 'take', lend: state.lend }] }
      if (event.kind !== 'frame') return { state, effects: [] }
      const answer = event.answer ?? {}
      const idle = { ...state, inflight: false }
      switch (answer.kind) {
        case 'frame':
          return { state: idle, effects: [{ kind: 'saw', lend: state.lend, frame: answer }] }
        case 'paused':
          return {
            state: { kind: 'paused', lend: state.lend, window: state.window, why: answer.why ?? 'paused' },
            effects: [{ kind: 'unseen', lend: state.lend, why: 'paused', said: answer.why }],
          }
        case 'ended':
          return {
            state: { kind: 'over', why: answer.why ?? 'ended' },
            effects: [{ kind: 'unseen', lend: state.lend, why: 'ended', said: answer.why }, { kind: 'closed', lend: state.lend }],
          }
        case 'not-started':
          return { state: idle, effects: [] }
        default:
          // cannot-take-this-one and anything else: the lend goes on, this one frame did not come.
          return { state: idle, effects: [{ kind: 'unseen', lend: state.lend, why: 'failed', said: answer.why }] }
      }
    }
    case 'paused':
      if (event.kind !== 'frame') return { state, effects: [] }
      if ((event.answer ?? {}).kind === 'frame')
        return {
          state: { kind: 'watching', lend: state.lend, window: state.window, inflight: false },
          effects: [{ kind: 'saw', lend: state.lend, frame: event.answer }],
        }
      if ((event.answer ?? {}).kind === 'ended')
        return {
          state: { kind: 'over', why: event.answer.why ?? 'ended' },
          effects: [{ kind: 'closed', lend: state.lend }],
        }
      return { state, effects: [] }
    default:
      return { state, effects: [] }
  }
}

/** What the person should be told, from the state alone: a sentence, or none while all is well. */
export function saying(state) {
  switch (state.kind) {
    case 'shut':
      return ''
    case 'asking':
      return 'Click the window you want it to see.'
    case 'waiting':
      return 'Waiting for you to pick a window.'
    case 'watching':
      return `Watching ${state.window.app} · ${state.window.title}`.trim()
    case 'paused':
      return 'Watching is paused. Only you can start it again.'
    case 'over':
      return `Watching ended: ${state.why}`
    default:
      return ''
  }
}
