// The tab of the plugin in the side area of a session. While a call is on in that session, it asks the person
// for a window, feeds what the device sees to the kernel in a worker, puts each picture the kernel keeps into
// the host's media store, and hands the entries to its own server side.
// It knows nothing of how the kernel decides. It is in the session it watches: a call in another session is
// another session's tab.
import { didBody, entryBody, keepBody, placeOf, showBody, waitedBody, watchingBody, windowFor } from './bodies.js'
import { FATE } from './fate.js'
import { NOTHING, handedOver } from './handing.js'
import { reaching } from './reaching.js'
import { uploaded } from './upload.js'
import { shown } from './monitor.js'
import { meaning, watching as watchingIs } from './watched.js'
import { couldNotDraw, noLongerShared, wentStill, whyNotHanded, whyWatching } from './words.js'
import { NONE, stepping, telling, watched } from './watchers.js'
import { NONE as NO_WAITS, after, difference, over, owed } from './waits.js'

const EVERY_MS = 500
/** How many beats between asking the call what the agent is waiting for: often enough to feel kept, cheap enough. */
const WAITS_EVERY = 4
// How many times a call to the plugin's own server side is asked again while its protocol is not there.
const WAITS = 20
/** A time on the call clock, as a person reads it. */
function clock(ms) {
  const all = Math.max(0, Math.round(ms / 1000))
  return `${String(Math.floor(all / 60))}:${String(all % 60).padStart(2, '0')}`
}

/** What the person reads of one entry. The words that went to the call are not shown: they are not for them. */
const said = ({ at, pictures, fate, why }) =>
  [
    clock(at),
    pictures === 0 ? '只有一行字' : '带上了画面',
    fate === 'taken' ? '' : `（${whyNotHanded(why)}）`,
  ]
    .filter(Boolean)
    .join(' ')


/** Where every look of this tab is written down: one entry a part, so a reader sees them together. */
const LOOK = {
  tab: { display: 'flex', flexDirection: 'column', gap: 'var(--omne-space-block)', padding: 'var(--omne-space-block)' },
  heading: { margin: 0, font: 'var(--omne-text-caption)', fontWeight: 'var(--omne-weight-strong)', color: 'var(--omne-ink-muted)' },
  card: { border: '1px solid var(--omne-line)', borderRadius: 'var(--omne-radius-card)', background: 'var(--omne-surface-panel)', overflow: 'hidden' },
  view: { position: 'relative', background: 'var(--omne-surface-field)', borderBottom: '1px solid var(--omne-line-subtle)', aspectRatio: '16 / 10', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  // The one look that is not a constant: a window whose frames stopped is drained of colour.
  picture: look => ({ width: '100%', height: '100%', objectFit: 'contain', display: 'block', filter: look === 'still' ? 'grayscale(1) brightness(0.82)' : 'none' }),
  said: { position: 'absolute', padding: '0 var(--omne-space-inline)', borderRadius: 'var(--omne-radius-chip)', background: 'var(--omne-surface-overlay)', color: 'var(--omne-ink-muted)', font: 'var(--omne-text-caption)' },
  row: { display: 'flex', alignItems: 'center', gap: 'var(--omne-space-inline)', padding: 'var(--omne-space-inline)' },
  title: { flex: '1 1 auto', minWidth: 0, font: 'var(--omne-text-ui)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  monitor: { display: 'flex', alignItems: 'center', gap: 'var(--omne-space-inline)' },
  head: { flex: '1 1 auto', margin: 0 },
  kept: { display: 'flex', flexDirection: 'column', gap: 'var(--omne-space-block)' },
}

/** One part of the tab: its heading and what is under it. A part with nothing under it is not drawn at all. */
function part(React, title, body) {
  return body === null ? null : React.createElement('section', null, React.createElement('h3', { style: LOOK.heading }, title), body)
}

/**
 * One card of the monitor: the window's latest frame, its name, and a stop of its own. A window being watched is
 * the normal state and the card says nothing then; a frame that stopped coming is drained of colour and the card
 * says why. Nothing here is drawn that is not a fact: no counting, no made-up progress.
 */
function card(kit, one, look, stop) {
  const { React, ui } = kit
  const said = shown(one, look)
  return React.createElement(
    'div',
    {
      key: one.lend,
      'data-window': one.lend,
      'data-window-kind': one.kind,
      style: LOOK.card,
    },
    React.createElement(
      'div',
      {
        'data-window-view': said.look,
        style: LOOK.view,
      },
      said.picture === null
        ? null
        : React.createElement('img', {
            src: said.picture,
            alt: `「${said.title}」现在的画面`,
            style: LOOK.picture(said.look),
          }),
      said.said === ''
        ? null
        : React.createElement(
            'span',
            {
              'data-window-said': '',
              style: LOOK.said,
            },
            said.said,
          ),
    ),
    React.createElement(
      'div',
      {
        style: LOOK.row,
      },
      React.createElement(
        'span',
        {
          style: LOOK.title,
        },
        said.title,
      ),
      React.createElement(
        ui.Button,
        { variant: 'ghost', size: 'icon', 'aria-label': `不看「${said.title}」了`, onClick: stop },
        React.createElement(ui.StopIcon, { 'aria-hidden': 'true' }),
      ),
    ),
  )
}

/**
 * The one word for what the tab is doing, from them all: watching while any window is, else paused while any is,
 * else asking while the person has been asked, else shut. The whole tab shows it, and the shared map reads it.
 */
const kindOf = state => {
  const seen = watched(state)
  if (seen.some(one => one.kind === 'watching')) return 'watching'
  if (seen.some(one => one.kind === 'paused')) return 'paused'
  return state.asking ? 'asking' : 'shut'
}

/** The number of a call: 128 random bits as thirty-two hex digits. It is made here and goes only into entries. */
function callNumber() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

/** The worker, and one promise for each thing asked of it. */
function thread() {
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
  const waiting = new Map()
  let next = 0
  worker.onmessage = message => {
    const { id, effects, failed } = message.data ?? {}
    const held = waiting.get(id)
    waiting.delete(id)
    if (held === undefined) return
    if (failed === undefined) held.done(effects ?? [])
    else held.fail(new Error(failed))
  }
  const ask = (what, args, transfer = []) =>
    new Promise((done, fail) => {
      next += 1
      waiting.set(next, { done, fail })
      worker.postMessage({ id: next, what, args }, transfer)
    })
  return { ask, stop: () => worker.terminate() }
}

/** What one call holds: its number, its kernel, which lend is which stream, and what was uploaded already. */
function callOf(session, preset) {
  const kernel = thread()
  void kernel.ask('start', [{ preset }])
  return {
    number: callNumber(),
    session,
    kernel,
    state: NONE,
    streams: new Map(),
    nextStream: 0,
    refs: new Map(),
    speaking: false,
    handing: NOTHING,
    work: Promise.resolve(),
    // What the agent asked to be told about, as this page has told the device, and the beats since it last asked.
    waits: NO_WAITS,
    beats: 0,
    // The numbers of the place this page last drew and the asking it last put the picker up for: each is done once
    // even when saying so to the server did not get through.
    did: { point: 0, asked: 0 },
    windows: new Map(),
  }
}

export function panel({ React, ui, ports, shell }) {
  const observe = ports.observe
  const call = ports.call
  const media = ports['media/v1']
  const mine = ports['screen-share/v1']

  function Watching({ session: ours }) {
    const [inCall, setInCall] = React.useState(false)
    const [state, setState] = React.useState(NONE)
    const [looks, setLooks] = React.useState(() => new Map())
    const [reach, setReach] = React.useState({ tried: 0, gave: false })
    const [kept, setKept] = React.useState([])
    const [entries, setEntries] = React.useState([])
    const [trouble, setTrouble] = React.useState('')
    const held = React.useRef(undefined)

    React.useEffect(() => {
      /** What went wrong is the person's to see: nothing here fails in silence. */
      const failed = failure => setTrouble(String(failure?.message ?? failure).slice(0, 300))

      /**
       * One operation of this plugin's own server side. A protocol can reach the application a moment after the
       * page: until it does the client has no such method at all, so a name that is not a function yet is the
       * same as an answer of unavailable. Each operation here is safe to ask twice.
       */
      const reached = async (name, body) => {
        for (let tries = 0; ; tries += 1) {
          const answer = typeof mine[name] === 'function' ? await mine[name](body) : undefined
          if (answer !== undefined && answer.outcome !== 'unavailable') {
            setReach({ tried: tries, gave: false, reached: true })
            return answer
          }
          if (tries === WAITS) {
            setReach({ tried: tries, gave: true })
            return answer
          }
          setReach({ tried: tries + 1, gave: false })
          await new Promise(done => setTimeout(done, EVERY_MS))
        }
      }

      /** Carries out what the kernel answered, one answer after another: a picture is up before an entry names it. */
      const told = (now, effects) => {
        now.work = now.work
          .then(async () => {
            const tenant = shell.scope.get()
            for (const effect of effects) {
              if (effect.kind === 'keep') {
                const ref = await uploaded(media, tenant, effect.picture, effect.mediaType)
                now.refs.set(effect.screen, ref)
                const answer = await reached(
                  'keep',
                  keepBody({ call: now.number, ...effect, ref }),
                )
                // A screen the timeline did not take is not shown as kept; its picture still goes with entries.
                if (answer?.outcome === 'succeeded' && answer.body.kept === true)
                  setKept(before => [{ screen: effect.screen, since: effect.since, keptAt: effect.keptAt }, ...before].slice(0, 12))
                else failed(`第 ${effect.screen} 屏没能记下来，等下再试试`)
              }
              if (effect.kind === 'watch-hit' || effect.kind === 'watch-gone') {
                const hit = effect.kind === 'watch-hit'
                const seconds = now.waits.get(effect.watch)?.stillSeconds ?? 0
                const window = now.windows.get(effect.stream) ?? '那个窗口'
                now.waits = over(now.waits, effect.watch)
                // The agent asked to be told. One that happened is handed over now, which is the point of
                // asking; one whose window is gone is owed too, and rides along with the next thing said.
                // One the agent took back itself needs no note: it knows.
                const owes = owed(effect)
                if (owes !== 'nothing') {
                  const text = hit ? wentStill({ window, seconds, id: effect.watch }) : noLongerShared({ window, id: effect.watch })
                  const answer = await give(now)({
                    request: `${now.number}-wait-${String(effect.watch)}`,
                    text,
                    contents: [],
                    wake: owes === 'now',
                  })
                  if (answer.fate !== 'taken') failed(`等的第 ${String(effect.watch)} 件没能告诉它：${whyNotHanded(answer.why ?? "")}`)
                }
                await reached('waited', waitedBody({ call: now.number, id: effect.watch }))
              }
              if (effect.kind === 'entry') {
                for (const view of effect.views ?? []) {
                  if (view.picture === null) continue
                  const ref = await uploaded(media, tenant, view.picture, 'image/jpeg')
                  const answer = await reached('show', showBody({ call: now.number, ...view, ref }))
                  if (answer?.outcome !== 'succeeded' || answer.body.kept !== true)
                    failed(`第 ${view.screen} 屏的带圈图没能记下来`)
                }
                const contents = []
                for (const one of effect.pictures ?? []) {
                  const ref =
                    one.picture === null
                      ? now.refs.get(one.screen)
                      : await uploaded(media, tenant, one.picture, 'image/jpeg')
                  if (ref === undefined) continue
                  contents.push(ref)
                  // A picture made for this sentence (rings, a close-up) is kept by its screen, to be asked for later.
                  if (one.picture !== null) {
                    const answer = await reached('show', showBody({ call: now.number, ...one, ref }))
                    if (answer?.outcome !== 'succeeded' || answer.body.kept !== true)
                      failed(`第 ${one.screen} 屏的${one.shows === 'close-up' ? '近看' : '带圈的图'}没能记下来`)
                  }
                }
                const missing = (effect.pictures ?? []).length - contents.length
                if (missing > 0) failed(`这一句有 ${missing} 张图没带上：没传成`)
                const after = await handedOver(
                  now.handing,
                  {
                    request: `${now.number}-${String(effect.to)}`,
                    text: effect.text,
                    contents,
                    ...(effect.blind === true ? { blind: true } : {}),
                  },
                  give(now),
                )
                now.handing = after.state
                if (after.lost !== undefined) failed('更早的一条不知道有没有交进去，已经放掉')
                const { fate, why } = after
                const taken = await observe.now()
                setEntries(before =>
                  [
                    {
                      from: effect.from,
                      at: effect.to,
                      taken,
                      screens: (effect.pictures ?? []).map(one => one.screen),
                      pictures: contents.length,
                      fate,
                      why,
                    },
                    ...before,
                  ].slice(0, 12),
                )
              }
            }
          })
          .catch(failed)
      }
      /** Hands one entry to this plugin's server side. A request the server did not take as one took nothing. */
      const give = now => async entry => {
        const answer = await reached('entry', entryBody({ call: now.number, session: now.session, ...entry }))
        return answer?.outcome === 'succeeded'
          ? answer.body
          : { fate: 'refused', why: String(answer?.outcome ?? 'no answer') }
      }
      const asked = async (now, what, args, transfer) => told(now, await now.kernel.ask(what, args, transfer))

      const carry = async (now, effects) => {
        for (const effect of effects) {
          if (effect.kind === 'ask') {
            const answer = await observe.watch('通话里让它看你指的这个窗口。')
            await step({ kind: 'lent', lend: answer.lend, why: answer.why })
          }
          if (effect.kind === 'settle')
            void observe.settled(effect.lend).then(answer => step({ kind: 'settled', lend: effect.lend, answer }), failed)
          if (effect.kind === 'take')
            void observe.frame(effect.lend).then(answer => step({ kind: 'frame', lend: effect.lend, answer }), failed)
          if (effect.kind === 'release') void Promise.resolve(observe.release(effect.lend)).catch(failed)
          if (effect.kind === 'opened') {
            now.nextStream += 1
            now.streams.set(effect.lend, now.nextStream)
            now.windows.set(now.nextStream, `${effect.window.app} · ${effect.window.title}`)
            await asked(now, 'opened', [now.nextStream, `${effect.window.app} · ${effect.window.title}`])
          }
          const stream = now.streams.get(effect.lend)
          if (stream === undefined) continue
          if (effect.kind === 'closed') await asked(now, 'closed', [stream])
          if (effect.kind === 'unseen') await asked(now, 'blind', [stream, await observe.now(), effect.why])
          if (effect.kind === 'saw') {
            const frame = effect.frame
            // The person watches what it watches: the latest frame of this window stays in hand, the one before
            // it is let go of, so the monitor shows now and holds nothing else.
            const look = URL.createObjectURL(frame.picture)
            setLooks(before => {
              const after = new Map(before)
              const gone = after.get(effect.lend)
              if (gone !== undefined) URL.revokeObjectURL(gone)
              after.set(effect.lend, look)
              return after
            })
            const bytes = new Uint8Array(await frame.picture.arrayBuffer())
            for (const sample of frame.pointer ?? []) {
              const [x, y] =
                sample.outside === true ? [-1, -1] : [Math.round(sample.x * 10_000), Math.round(sample.y * 10_000)]
              await asked(now, 'pointer', [stream, sample.at ?? frame.takenAt, x, y])
            }
            await asked(now, 'frame', [stream, frame.takenAt, bytes], [bytes.buffer])
          }
        }
      }

      /**
       * What the agent asked to be told about, told to the device.
       *
       * The call is the authority: the page holds only what it has told the device, and tells it the difference.
       * A beat that cannot reach the server leaves what the device holds alone rather than taking it all back.
       */
      const waiting = async now => {
        now.beats += 1
        if (now.beats % WAITS_EVERY !== 0) return
        const answer = await reached('watching', watchingBody({ call: now.number }))
        if (answer?.outcome !== 'succeeded') return
        // The agent asked the person for a window: the same step as the person pressing the button themselves,
        // so they see the one picker they know, with the reason this plugin always gives.
        const [asking] = answer.body.asked ?? []
        if (asking !== undefined && asking !== now.did.asked) {
          now.did.asked = asking
          held.start?.()
          await reached('did', didBody({ call: now.number, asked: asking }))
        }
        // Where the agent pointed: drawn on the window it was read off, or the newest one when it named none.
        // Each place is handled once, drawn or not; a place that could not be drawn is told back to the agent,
        // because it believes the person sees a ring.
        const at = placeOf(answer.body)
        if (at !== undefined && at.id !== now.did.point) {
          const where = windowFor(now.streams, at)
          if (where !== undefined) {
            const told = await observe.point(where, { x: at.x, y: at.y }, at.words)
            const why = told?.kind === 'pointed' ? '' : whyWatching(String(told?.kind ?? ''))
            if (why !== '') failed(`没能在你的屏上标出它说的那一处：${why}`)
            now.did.point = at.id
            await reached('did', didBody({ call: now.number, point: at.id }))
            if (why !== '')
              await give(now)({
                request: `${now.number}-point-${String(at.id)}`,
                text: couldNotDraw(why),
                contents: [],
                wake: true,
              })
          } else if (at.stream !== undefined) {
            // The window it pointed at is not the one on screen any more: that is a fact it needs to know.
            now.did.point = at.id
            await give(now)({
              request: `${now.number}-point-${String(at.id)}`,
              text: couldNotDraw('那扇窗已经不在共享里了'),
              contents: [],
              wake: true,
            })
            await reached('did', didBody({ call: now.number, point: at.id }))
          }
          // With no window named and nothing shared yet, the place stays until a window is shown.
        }
        const wanted = answer.body.watches ?? []
        const change = difference(now.waits, wanted)
        // Of the windows being watched, the one picked last: a note names it by its title, so the agent sees
        // which one it is waiting on.
        const stream = [...now.streams.values()].at(-1)
        for (const one of change.set) {
          if (stream === undefined) {
            // Nothing is being watched, so nothing could ever go still: say so instead of waiting for ever.
            await give(now)({
              request: `${now.number}-wait-${String(one.id)}`,
              text: noLongerShared({ window: '没有在共享的窗口', id: one.id }),
              contents: [],
              wake: false,
            })
            await reached('waited', waitedBody({ call: now.number, id: one.id }))
            continue
          }
          await asked(now, 'watch', [one.id, stream, one.stillSeconds * 1000])
        }
        for (const id of change.stop) await asked(now, 'unwatch', [id])
        now.waits = after(now.waits, change, stream === undefined ? [] : wanted)
      }

      const step = async event => {
        const now = held.current
        if (now === undefined) return
        // What goes wrong here is the person's to see: a port that is not there, a worker that did not start.
        try {
          const found = stepping(now.state, event)
          now.state = found.state
          setState(found.state)
          watchingIs(ours, { call: now.number, state: meaning(kindOf(found.state)) })
          await carry(now, found.effects)
          if (event.kind === 'tick') await waiting(now)
        } catch (failure) {
          failed(failure)
        }
      }

      /** The call says whether one is on and when each side speaks: watching lives and ends with the call. */
      const heard = async () => {
        const said = call.read()
        const on = said?.kind === 'in-call' && said.session === ours
        if (on && held.current === undefined) {
          // What the person set holds for the whole call: a call does not change preset halfway.
          const asked = await reached('watching', watchingBody({ call: '0'.repeat(32) }))
          held.current = callOf(said.session, asked?.outcome === 'succeeded' ? asked.body.preset : 'lean')
          setInCall(true)
          setKept([])
          setEntries([])
        }
        const now = held.current
        if (now === undefined) return
        if (!on) {
          await step({ kind: 'stop' })
          held.current = undefined
          now.kernel.stop()
          setInCall(false)
          setState(NONE)
          watchingIs(ours, { call: now.number, state: 'idle' })
          return
        }
        const speaking = (said.spans ?? []).some(one => one.side === 'person' && one.to === null)
        if (speaking === now.speaking) return
        now.speaking = speaking
        await asked(now, speaking ? 'speechStart' : 'speechEnd', [await observe.now()])
      }
      const listen = () => void heard().catch(failed)

      const start = () => void step({ kind: 'start' })
      held.start = start
      // The render reaches the loop only through here: `step` lives in this effect, nothing outside it can see it.
      held.step = step
      const beat = setInterval(() => void step({ kind: 'tick' }), EVERY_MS)
      const unsubscribe = call.subscribe(listen)
      listen()
      return () => {
        clearInterval(beat)
        unsubscribe()
        // What this session is doing is not let go here: the line above the composer shows it whether or not
        // this tab is the one open, and a session is one of the few the person opened in this run.
        const now = held.current
        if (now === undefined) return
        void step({ kind: 'stop' }).finally(() => now.kernel.stop())
        held.current = undefined
      }
    }, [])

    const words = telling(state)
    const reach_ = reaching(reach)
    const seen = watched(state)
    const can = inCall && !state.asking
    return React.createElement(
      'div',
      {
        className: 'screen-share-tab',
        style: LOOK.tab,
        'data-screen': 'state',
        'data-kind': kindOf(state),
        'data-in-call': String(inCall),
        'data-ones': state.ones.map(one => `${one.kind}:${String(one.lend ?? '')}`).join(','),
        'data-ended': state.ended === null || state.ended === undefined ? '' : `${state.ended.title}:${state.ended.why}`,
      },
      React.createElement(
        'div',
        {
          className: 'screen-share-head',
          style: LOOK.monitor,
        },
        can
          ? React.createElement(
              ui.Button,
              { variant: 'secondary', onClick: () => held.start?.() },
              seen.length === 0 ? '让它看一个窗口' : '再看一个窗口',
            )
          : null,
        words === ''
          ? null
          : React.createElement('p', { 'data-screen': 'said', style: LOOK.head }, words),
        seen.length === 0
          ? null
          : React.createElement(
              ui.IconButton,
              { label: seen.length === 1 ? '不看了' : '都不看了', tooltipSide: 'left', onClick: () => void held.step?.({ kind: 'stop' }) },
              React.createElement(ui.StopIcon, { 'aria-hidden': 'true' }),
            ),
      ),
      // The monitor: one card a window, its latest frame in it. What has happened is the ledger below.
      part(
        React,
        '看着的窗口',
        seen.length === 0
          ? null
          : React.createElement(
              'div',
              { 'data-screen': 'monitor', style: LOOK.kept },
              seen.map(one =>
                card({ React, ui }, one, looks.get(one.lend), () => void held.step?.({ kind: 'stop', lend: one.lend })),
              ),
            ),
      ),
      // Before this plugin's own side answers, and after it is given up on: neither moment is left silent.
      reach_.kind === 'reaching' && inCall
        ? React.createElement(ui.LoadingState, { label: reach_.said, 'data-screen': 'reaching' })
        : null,
      reach_.kind === 'gave-up'
        ? React.createElement(
            ui.InlineNotice,
            { tone: 'danger', title: '接不上', 'data-screen': 'gave-up' },
            said.said,
          )
        : null,
      trouble === '' ? null : React.createElement(ui.InlineNotice, { tone: 'danger', title: '没能看成' }, trouble),
      inCall
        ? null
        : React.createElement(ui.EmptyState, {
            icon: ui.ViewIcon,
            title: '通话里它才看得见',
            hint: '接通之后，你指一个窗口，它就能看着那个窗口说话。',
            'data-screen': 'idle',
          }),
      inCall && entries.length === 0 && kept.length === 0 && seen.length === 0 && !state.asking
        ? React.createElement(ui.EmptyState, {
            icon: ui.ViewIcon,
            title: '还没看任何窗口',
            hint: '点上面那个钮，再在屏上点你要它看的窗口。',
            'data-screen': 'nothing',
          })
        : null,
      part(
        React,
        '这一通的来往',
        entries.length === 0
          ? null
          : React.createElement(
              'div',
              { 'data-screen': 'entries' },
            React.createElement(
              ui.TraceRows,
              null,
              entries.map(one =>
                React.createElement(
                  'div',
                  {
                    key: one.at,
                    'data-entry': '',
                    'data-pictures': String(one.pictures),
                    'data-fate': one.fate,
                    'data-why': one.why,
                    'data-from': String(one.from),
                    'data-at': String(one.at),
                    'data-taken': String(one.taken),
                    'data-screens': one.screens.join(' '),
                  },
                  React.createElement(
                    ui.TraceRow,
                    {
                      status: FATE[one.fate].status,
                      statusLabel: FATE[one.fate].label,
                      verb: FATE[one.fate].verb,
                      ...(one.pictures === 0 ? {} : { chip: `${String(one.pictures)} 张图` }),
                    },
                    said(one),
                  ),
                ),
              ),
            ),
          ),
      ),
      kept.length === 0
        ? null
        : React.createElement(
            'div',
            { 'data-screen': 'kept' },
            React.createElement(
              ui.FactList,
              { 'aria-label': '留下的屏' },
              kept.map(one =>
                React.createElement(
                  ui.FactRow,
                  { key: one.screen, term: `#${String(one.screen)}` },
                  React.createElement(
                    'span',
                    {
                      'data-kept': '',
                      'data-screen-no': String(one.screen),
                      'data-since': String(one.since),
                      'data-kept-at': String(one.keptAt),
                    },
                    clock(one.since),
                  ),
                ),
              ),
            ),
          ),
    )
  }

  return {
    id: 'screen-share',
    order: 55,
    anchor: 'session.side',
    label: '看屏幕',
    // The subject of a point is the text the host encoded it to; for the side of a session that is its id.
    render: ({ subject }) => React.createElement(Watching, { session: subject }),
  }
}

// The card is drawn from the kit it is given, never from anything of the module: a test can draw one.
export { card }
