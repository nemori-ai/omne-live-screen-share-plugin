/** A storage port as the host lends it: every answer is `{ outcome: 'done', value }`, and it keeps what it is given. */
export function storage() {
  const held = new Map()
  const done = value => ({ outcome: 'done', value })
  return {
    held,
    async get({ key }) {
      return done(held.has(key) ? { found: true, value: held.get(key) } : { found: false })
    },
    async put({ key, value }) {
      held.set(key, value)
      return done({})
    },
    async list({ prefix = '', after = '', limit = 100 }) {
      const keys = [...held.keys()].filter(key => key.startsWith(prefix) && key > after).sort()
      const page = keys.slice(0, limit)
      return done({
        entries: page.map(key => ({ key, kind: 'data', bytes: 0, updated: 0 })),
        next: keys.length > limit ? page.at(-1) : null,
      })
    },
  }
}

export const CALL = '0123456789abcdef0123456789abcdef'
export const OTHER = 'fedcba9876543210fedcba9876543210'
export const ref = name => ({ storage: 'media', key: `k${name}`, mediaType: 'image/jpeg', bytes: '100', digest: `sha256:${name}` })
/** One kept screen as the page hands it to the server side. */
export const screen = (number, since) => ({
  call: CALL,
  screen: number,
  stream: 1,
  since,
  keptAt: since + 700,
  line: `${(since / 1000).toFixed(1)}s window "Editor" screen #${number}: changed`,
  ref: ref(number),
})
