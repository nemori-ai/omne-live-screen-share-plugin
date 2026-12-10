// What this plugin is doing in each session, for the two members of its own that draw it: the tab watches and
// writes here, the line above the composer reads.
//
// Both members are loaded from files of one package, so both hold this one module and this one map. A host that
// loaded each member in a realm of its own would give them a map each: then the line says nothing, which is what
// it says before the tab is opened anyway.

/** What a state of the watching means for the one line above the composer. */
const MEANS = {
  shut: 'in-call',
  asking: 'in-call',
  waiting: 'in-call',
  watching: 'watching',
  paused: 'blind',
  over: 'blind',
}

/** What the line should say this session is doing: a state it does not know means nothing is watched. */
export const meaning = kind => MEANS[kind] ?? 'in-call'

const held = new Map()
const listeners = new Set()

const tell = () => {
  for (const listener of [...listeners]) listener()
}

/** What the tab of a session is doing now: its call number and which state its watching is in. */
export const watchedIn = session => held.get(session)

/** The tab says what it is doing; saying nothing at all means this session watches nothing. */
export function watching(session, what) {
  if (what === undefined) held.delete(session)
  else held.set(session, what)
  tell()
}

/** Told whenever any session's watching changed. */
export function whenWatchedChanges(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
