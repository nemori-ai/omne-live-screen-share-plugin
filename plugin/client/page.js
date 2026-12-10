// The page of the plugin: it asks the person for a window, feeds what the device sees to the kernel in a
// worker, and hands what the kernel makes to its own server side. It knows nothing of how the kernel decides.
import { SHUT, saying, stepped } from './watching.js'

const EVERY_MS = 500

/** Bytes as the text a protocol carries them in. */
function base64(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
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

export function page({ React, ui, ports }) {
  const observe = ports.observe
  const call = ports.call
  const mine = ports['screen-share/v1']
  const lacking = ['observe', 'call', 'screen-share/v1'].filter(name => ports[name] === undefined)

  function Screen() {
    const [state, setState] = React.useState(SHUT)
    const [kept, setKept] = React.useState([])
    const [entries, setEntries] = React.useState([])
    const [trouble, setTrouble] = React.useState('')
    const held = React.useRef({ state: SHUT, kernel: undefined, streams: new Map(), next: 0, spoke: false })

    const carry = React.useCallback(
      async effects => {
        const now = held.current
        for (const effect of effects) {
          if (effect.kind === 'ask') void start()
          if (effect.kind === 'settle') void settle(effect.lend)
          if (effect.kind === 'take') void take(effect.lend)
          if (effect.kind === 'release') void observe.release(effect.lend)
          if (effect.kind === 'opened') {
            now.next += 1
            now.streams.set(effect.lend, now.next)
            await told(await now.kernel.ask('opened', [now.next, `${effect.window.app} · ${effect.window.title}`]))
          }
          if (effect.kind === 'closed') {
            const stream = now.streams.get(effect.lend)
            if (stream !== undefined) await told(await now.kernel.ask('closed', [stream]))
          }
          if (effect.kind === 'saw') await saw(effect.lend, effect.frame)
          if (effect.kind === 'unseen') {
            const stream = now.streams.get(effect.lend)
            if (stream !== undefined)
              await told(await now.kernel.ask('blind', [stream, await observe.now(), effect.why]))
          }
        }
      },
      [],
    )

    const step = React.useCallback(
      async event => {
        // What goes wrong here is the person's to see: a port that is not there, a worker that did not start.
        try {
          const found = stepped(held.current.state, event)
          held.current.state = found.state
          setState(found.state)
          await carry(found.effects)
        } catch (failure) {
          setTrouble(String(failure?.stack ?? failure).slice(0, 300))
        }
      },
      [carry],
    )

    async function told(effects) {
      const screens = []
      const made = []
      for (const effect of effects) {
        if (effect.kind === 'keep') {
          screens.push({ screen: effect.screen, line: effect.line })
          await mine.keep({
            screen: effect.screen,
            line: effect.line,
            mediaType: effect.mediaType,
            picture: base64(effect.picture),
          })
        }
        if (effect.kind === 'entry') {
          made.push({ from: effect.from, to: effect.to, text: effect.text })
          await mine.entry({
            from: effect.from,
            to: effect.to,
            level: effect.level,
            text: effect.text,
            pictures: (effect.pictures ?? []).map(one => ({
              screen: one.screen,
              shows: one.shows,
              picture: one.picture === null ? '' : base64(one.picture),
            })),
          })
        }
      }
      if (screens.length > 0) setKept(before => [...screens, ...before].slice(0, 12))
      if (made.length > 0) setEntries(before => [...made, ...before].slice(0, 12))
    }

    async function start() {
      const answer = await observe.watch('这份 Plugin 想在通话里看你指的那个窗口。')
      await step({ kind: 'lent', lend: answer.lend, why: answer.why })
    }

    async function settle(lend) {
      await step({ kind: 'settled', answer: await observe.settled(lend) })
    }

    async function take(lend) {
      await step({ kind: 'frame', answer: await observe.frame(lend) })
    }

    async function saw(lend, frame) {
      const now = held.current
      const stream = now.streams.get(lend)
      if (stream === undefined) return
      const bytes = new Uint8Array(await frame.picture.arrayBuffer())
      for (const sample of frame.pointer ?? []) {
        const at = sample.at ?? frame.takenAt
        const [x, y] = sample.outside === true ? [-1, -1] : [Math.round(sample.x * 10_000), Math.round(sample.y * 10_000)]
        await told(await now.kernel.ask('pointer', [stream, at, x, y]))
      }
      await told(await now.kernel.ask('frame', [stream, frame.takenAt, bytes], [bytes.buffer]))
    }

    React.useEffect(() => {
      const kernel = thread()
      held.current.kernel = kernel
      void kernel.ask('start', [{ preset: 'lean' }])
      const beat = setInterval(() => void step({ kind: 'tick' }), EVERY_MS)
      // The call says when each side speaks; the kernel cuts its entries by the person's sentences.
      const heard = async () => {
        const now = held.current
        if (now.kernel === undefined) return
        const said = call.read()
        const speaking =
          said?.kind === 'in-call' && (said.spans ?? []).some(one => one.side === 'person' && one.to === null)
        if (speaking === now.spoke) return
        now.spoke = speaking
        const at = await observe.now()
        await told(await now.kernel.ask(speaking ? 'speechStart' : 'speechEnd', [at]))
      }
      const unsubscribe = call.subscribe(() => void heard().catch(failure => setTrouble(String(failure))))
      return () => {
        clearInterval(beat)
        unsubscribe()
        void step({ kind: 'stop' })
        kernel.stop()
      }
    }, [])

    const words = saying(state)
    return React.createElement(
      ui.PageColumn,
      null,
      React.createElement(ui.PageHeader, { title: '看屏幕' }),
      lacking.length === 0
        ? null
        : React.createElement('p', { 'data-screen': 'lacking' }, `这些没借到：${lacking.join('、')}`),
      React.createElement(
        'div',
        { 'data-screen': 'state', 'data-kind': state.kind },
        React.createElement('button', { onClick: () => void step({ kind: 'start' }) }, '让它看一个窗口'),
        words === '' ? null : React.createElement('p', { 'data-screen': 'said' }, words),
        trouble === '' ? null : React.createElement('p', { 'data-screen': 'trouble' }, trouble),
      ),
      React.createElement(
        'ol',
        { 'data-screen': 'entries' },
        entries.map(one =>
          React.createElement('li', { key: `${one.from}-${one.to}` }, one.text),
        ),
      ),
      React.createElement(
        'ol',
        { 'data-screen': 'kept' },
        kept.map(one => React.createElement('li', { key: one.screen }, one.line)),
      ),
    )
  }

  return { title: '看屏幕', order: 55, icon: 'eye', render: () => React.createElement(Screen) }
}
