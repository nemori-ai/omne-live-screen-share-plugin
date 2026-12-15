// The server side of the plugin: it keeps the screens of a call on a timeline and hands each sentence's entry
// into the call. The pictures are not here: they are in the host's media store, and this holds references.
import { namedIn, reminded } from './reminder.js'
import { presetOf } from './settings.js'
import { counted, tallyOf } from './tally.js'
import { SOURCE } from './source.js'
import { flipped, kept, looked, setBlind, shown, validCall } from './timeline.js'
import { askOf, askShown, placeTold, pointDrawn, pointOf, watchStop, watchesOf } from './watches.js'

const text = { kind: 'text' }
// A text that may be empty: `text` is refused when empty, and a result the host refuses is answered as unknown.
const words = { kind: 'string' }
const count = { kind: 'count' }
const object = fields => ({ kind: 'object', fields })
const list = item => ({ kind: 'array', item })
const rule = of => ({ rule: of })
// A field that may be left out; the handler reads its absence as the quiet case.
const maybe = of => ({ rule: of, optional: true })

const reference = object({
  storage: rule(text),
  key: rule(text),
  mediaType: rule(text),
  bytes: rule(text),
  digest: rule(text),
})
// Where the agent pointed, for the page to draw once: the host draws it, the page only passes it on.
// x and y are thousandths of the window from its top left: a count is a whole number. id is its number: the
// part of the page that drew it says which with `did`, and until then every reading gives it again.
const pointing = object({
  id: rule(count),
  // The window the place was read off; left out when the call had kept no screen yet.
  stream: maybe(count),
  x: rule(count),
  y: rule(count),
  words: rule(words),
})
// One thing this call is waiting for: the page gives it to the device and tells the server what came of it.
const waiting = object({
  id: rule(count),
  stillSeconds: rule(count),
})
const screen = object({
  screen: rule(count),
  stream: rule(count),
  since: rule(count),
  keptAt: rule(count),
  line: rule(text),
  ref: rule(reference),
  // The picture's size in pixels; left out when the page could not read it from the bytes.
  width: maybe(count),
  height: maybe(count),
})

/** The size of each picture a note names, for those whose size the timeline has. */
async function sizesOf(storage, { call, text: note }) {
  const sizes = []
  for (const screen of namedIn(note)) {
    const found = await looked(storage, { call, screen })
    if (found.found === true && found.screen.width !== undefined)
      sizes.push({ screen, width: found.screen.width, height: found.screen.height })
  }
  return sizes
}

/** What the port said of one entry. Refused and unavailable both took nothing; anything else is not known. */
export function fateOf(answer) {
  if (answer?.outcome === 'done') return { fate: 'taken', why: '' }
  if (answer?.outcome === 'refused' || answer?.outcome === 'unavailable')
    return { fate: 'refused', why: String(answer.reason ?? answer.outcome) }
  return { fate: 'unknown', why: '' }
}

export function protocol() {
  return {
    contract: {
      name: 'screen-share',
      major: 1,
      operations: {
        keep: {
          effect: 'commit',
          limit: 'small',
          body: object({ call: rule(text), ...screen.fields }),
          result: object({ kept: rule({ kind: 'boolean' }) }),
        },
        entry: {
          effect: 'commit',
          limit: 'small',
          body: object({
            call: rule(text),
            session: rule(text),
            request: rule(text),
            text: rule(text),
            contents: rule(list(reference)),
            // True hands the entry to whoever is behind the call now, instead of with the next thing said.
            // Left out for the usual entry: a required field this side does not send is refused before any
            // handler runs, and the refusal reaches no log on either side.
            wake: maybe({ kind: 'boolean' }),
            // True when every watched window of this call is blind (`Row::AllBlind`), gating timeline lookback.
            blind: maybe({ kind: 'boolean' }),
          }),
          // fate is taken, refused (nothing was taken, why says the reason) or unknown.
          result: object({ fate: rule(text), why: rule(words) }),
        },
        // A picture of a kept screen that shows more than the screen as kept: marked (rings) or close-up.
        show: {
          effect: 'commit',
          limit: 'small',
          body: object({ call: rule(text), screen: rule(count), shows: rule(text), ref: rule(reference) }),
          result: object({ kept: rule({ kind: 'boolean' }) }),
        },
        // What this call is running under and what it has used: the one line above the composer reads it.
        watching: {
          effect: 'read',
          limit: 'small',
          body: object({ call: rule(text) }),
          result: object({
            preset: rule(text),
            screens: rule(count),
            pictures: rule(count),
            entries: rule(count),
            bytes: rule(count),
            // What the agent asked to be told about: the page gives these to the device as it reads them.
            watches: rule(list(waiting)),
            // Where to point, if anywhere: none or one, given with every reading until `did` names it.
            point: rule(list(pointing)),
            // The number of the agent's asking the person to show it a window: none or one, the same way.
            asked: rule(list(count)),
          }),
        },
        // The page did what a reading of `watching` gave it: drew the place, or put the picker up. Reading takes
        // nothing away, because two parts of the page read and one acts; this is what takes it away.
        did: {
          effect: 'commit',
          limit: 'small',
          body: object({ call: rule(text), point: maybe(count), asked: maybe(count) }),
          result: object({ taken: rule({ kind: 'boolean' }) }),
        },
        // One the device answered: it happened, or its window closed. Either way the call stops waiting for it.
        waited: {
          effect: 'commit',
          limit: 'small',
          body: object({ call: rule(text), id: rule(count) }),
          result: object({ stopped: rule({ kind: 'boolean' }) }),
        },
        flip: {
          effect: 'read',
          limit: 'small',
          body: object({ call: rule(text), from: rule(count), to: rule(count) }),
          result: object({ screens: rule(list(screen)) }),
        },
        look: {
          effect: 'read',
          limit: 'small',
          body: object({ call: rule(text), screen: rule(count) }),
          result: object({ found: rule({ kind: 'boolean' }), screens: rule(list(screen)) }),
        },
      },
    },
    handlers: {
      async keep(body, { ports }) {
        const answer = await kept(ports.storage, body)
        if (answer.kept) await counted(ports.storage, { call: body.call, of: 'screen', bytes: Number(body.ref.bytes) })
        return { outcome: 'succeeded', body: answer }
      },
      // An entry the call did not take is said so with the reason, and one whose answer is not known is said
      // so: neither is handed again here. Whoever made it knows what to do with its words.
      async entry(body, { ports }) {
        if (!validCall(body.call)) return { outcome: 'succeeded', body: { fate: 'refused', why: 'invalid: call is the number of this call' } }
        // The line that tells the agent behind the call where the screens it was not shown are goes with the entry.
        const answer = await ports.intake.give({
          source: SOURCE,
          session: body.session,
          entry: {
            text: reminded({ text: body.text, call: body.call, sizes: await sizesOf(ports.storage, body) }),
            contents: body.contents,
            ...(body.wake === true ? { wake: true } : {}),
            // Keep screen notes for the worker alone: pushing them into the open voice call via
            // session.thinking.append right at the end of a spoken turn makes the voice model speak from
            // that text instead of emitting a delegation.
            quiet: true,
          },
          request: body.request,
        })
        const fate = fateOf(answer)
        if (fate.fate === 'taken') {
          await setBlind(ports.storage, { call: body.call, blind: body.blind === true })
          await counted(ports.storage, { call: body.call, of: 'entry' })
        }
        return { outcome: 'succeeded', body: fate }
      },
      async show(body, { ports }) {
        const answer = await shown(ports.storage, body)
        if (answer.kept) await counted(ports.storage, { call: body.call, of: 'picture', bytes: Number(body.ref.bytes) })
        return { outcome: 'succeeded', body: answer }
      },
      async watching(body, { ports }) {
        const [preset, tally, watching, at, asked] = await Promise.all([
          presetOf(ports),
          tallyOf(ports.storage, body.call),
          watchesOf(ports.storage, body.call),
          pointOf(ports.storage, body.call),
          askOf(ports.storage, body.call),
        ])
        const watches = watching.map(one => ({ id: one.id, stillSeconds: one.stillSeconds }))
        // A list of none or one: the contract has no field that may be missing, and none is the usual answer.
        const point = at === undefined ? [] : [placeTold(at)]
        return { outcome: 'succeeded', body: { preset, ...tally, watches, point, asked: asked === undefined ? [] : [asked] } }
      },
      async did(body, { ports }) {
        const drawn = body.point !== undefined && (await pointDrawn(ports.storage, { call: body.call, id: body.point }))
        const shown = body.asked !== undefined && (await askShown(ports.storage, { call: body.call, id: body.asked }))
        return { outcome: 'succeeded', body: { taken: drawn || shown } }
      },
      async waited(body, { ports }) {
        const answer = await watchStop(ports.storage, { call: body.call, id: body.id })
        return { outcome: 'succeeded', body: { stopped: answer.stopped === true } }
      },
      async flip(body, { ports }) {
        return { outcome: 'succeeded', body: await flipped(ports.storage, body) }
      },
      async look(body, { ports }) {
        const found = await looked(ports.storage, body)
        return {
          outcome: 'succeeded',
          body: { found: found.found, screens: found.found ? [found.screen] : [] },
        }
      },
    },
  }
}
