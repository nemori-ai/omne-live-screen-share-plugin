// The tab of the plugin in the side area of a session. While a call is on in that session, it asks the person
// for a window, feeds what the device sees to the kernel in a worker, puts each picture the kernel keeps into
// the host's media store, and hands the entries to its own server side.
// It knows nothing of how the kernel decides. It is in the session it watches: a call in another session is
// another session's tab.
import { NOTHING, handedOver } from './handing.js'
import { uploaded } from './upload.js'
import { SHUT, saying, stepped } from './watching.js'

const EVERY_MS = 500
// How many times a call to the plugin's own server side is asked again while its protocol is not there.
const WAITS = 20
/** What the person reads under an entry the call did not take, or may not have taken. */
const NOTE = { taken: () => '', refused: why => `（没有交进去：${why}）`, unknown: () => '（不知道有没有交进去）' }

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
function callOf(session) {
  const kernel = thread()
  void kernel.ask('start', [{ preset: 'lean' }])
  return {
    number: callNumber(),
    session,
    kernel,
    state: SHUT,
    streams: new Map(),
    nextStream: 0,
    refs: new Map(),
    speaking: false,
    handing: NOTHING,
    work: Promise.resolve(),
  }
}

export function panel({ React, ui, ports, shell }) {
  const observe = ports.observe
  const call = ports.call
  const media = ports['media/v1']
  const mine = ports['screen-share/v1']

  function Watching({ session: ours }) {
    const [inCall, setInCall] = React.useState(false)
    const [state, setState] = React.useState(SHUT)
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
          if ((answer !== undefined && answer.outcome !== 'unavailable') || tries === WAITS) return answer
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
                const answer = await reached('keep', {
                  call: now.number,
                  screen: effect.screen,
                  stream: effect.stream,
                  since: effect.since,
                  keptAt: effect.keptAt,
                  line: effect.line,
                  ref,
                })
                // A screen the timeline did not take is not shown as kept; its picture still goes with entries.
                if (answer?.outcome === 'succeeded' && answer.body.kept === true)
                  setKept(before => [{ screen: effect.screen, line: effect.line }, ...before].slice(0, 12))
                else failed(`第 ${effect.screen} 屏没记进时间线：${answer?.outcome ?? '没有答复'}`)
              }
              if (effect.kind === 'entry') {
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
                    const answer = await reached('show', { call: now.number, screen: one.screen, shows: one.shows, ref })
                    if (answer?.outcome !== 'succeeded' || answer.body.kept !== true)
                      failed(`第 ${one.screen} 屏的${one.shows === 'close-up' ? '近看' : '带圈的图'}没记进时间线`)
                  }
                }
                const missing = (effect.pictures ?? []).length - contents.length
                if (missing > 0) failed(`这一句有 ${missing} 张图没带上：没传成`)
                const after = await handedOver(
                  now.handing,
                  { request: `${now.number}-${String(effect.to)}`, text: effect.text, contents },
                  give(now),
                )
                now.handing = after.state
                if (after.lost !== undefined) failed('更早的一条不知道有没有交进去，已经放掉')
                const { fate, why } = after
                setEntries(before =>
                  [{ at: effect.to, text: effect.text, pictures: contents.length, fate, why }, ...before].slice(0, 12),
                )
              }
            }
          })
          .catch(failed)
      }
      /** Hands one entry to this plugin's server side. A request the server did not take as one took nothing. */
      const give = now => async entry => {
        const answer = await reached('entry', { call: now.number, session: now.session, ...entry })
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
            void observe.settled(effect.lend).then(answer => step({ kind: 'settled', answer }), failed)
          if (effect.kind === 'take')
            void observe.frame(effect.lend).then(answer => step({ kind: 'frame', answer }), failed)
          if (effect.kind === 'release') void Promise.resolve(observe.release(effect.lend)).catch(failed)
          if (effect.kind === 'opened') {
            now.nextStream += 1
            now.streams.set(effect.lend, now.nextStream)
            await asked(now, 'opened', [now.nextStream, `${effect.window.app} · ${effect.window.title}`])
          }
          const stream = now.streams.get(effect.lend)
          if (stream === undefined) continue
          if (effect.kind === 'closed') await asked(now, 'closed', [stream])
          if (effect.kind === 'unseen') await asked(now, 'blind', [stream, await observe.now(), effect.why])
          if (effect.kind === 'saw') {
            const frame = effect.frame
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

      const step = async event => {
        const now = held.current
        if (now === undefined) return
        // What goes wrong here is the person's to see: a port that is not there, a worker that did not start.
        try {
          const found = stepped(now.state, event)
          now.state = found.state
          setState(found.state)
          await carry(now, found.effects)
        } catch (failure) {
          failed(failure)
        }
      }

      /** The call says whether one is on and when each side speaks: watching lives and ends with the call. */
      const heard = async () => {
        const said = call.read()
        const on = said?.kind === 'in-call' && said.session === ours
        if (on && held.current === undefined) {
          held.current = callOf(said.session)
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
          setState(SHUT)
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
      const beat = setInterval(() => void step({ kind: 'tick' }), EVERY_MS)
      const unsubscribe = call.subscribe(listen)
      listen()
      return () => {
        clearInterval(beat)
        unsubscribe()
        const now = held.current
        if (now === undefined) return
        void step({ kind: 'stop' }).finally(() => now.kernel.stop())
        held.current = undefined
      }
    }, [])

    const words = saying(state)
    return React.createElement(
      'div',
      { 'data-screen': 'state', 'data-kind': state.kind, 'data-in-call': String(inCall) },
      React.createElement(
        ui.Button,
        { disabled: !inCall, onClick: () => held.start?.() },
        '让它看一个窗口',
      ),
      inCall ? null : React.createElement('p', { 'data-screen': 'idle' }, '通话接通后，可以让它看你指的一个窗口。'),
      words === '' ? null : React.createElement('p', { 'data-screen': 'said' }, words),
      trouble === '' ? null : React.createElement('p', { 'data-screen': 'trouble' }, trouble),
      React.createElement(
        'ol',
        { 'data-screen': 'entries' },
        entries.map(one =>
          React.createElement(
            'li',
            { key: one.at, 'data-pictures': String(one.pictures), 'data-fate': one.fate, 'data-why': one.why },
            `${one.text}${NOTE[one.fate](one.why)}`,
          ),
        ),
      ),
      React.createElement(
        'ol',
        { 'data-screen': 'kept' },
        kept.map(one => React.createElement('li', { key: one.screen }, one.line)),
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
