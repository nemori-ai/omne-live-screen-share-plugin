// Reading what a call used, as the host's usage records give it: tokens read anew, read from the cache and
// written to it, and what it cost. A record is given, not fetched: whoever ran the call fetches it.
//
// A record carries its tokens as a list of `{ name, state, lexeme, unit }`. A reading whose state is not
// "known" has no number: it is counted as unmeasured, never as zero, so a cache that was not reported cannot
// look like a cache that was never used.

/** The kinds of token a record may carry, as the host names them. */
export const KINDS = ['input', 'output', 'cache-read', 'cache-write', 'reasoning']

const number = value => {
  const many = typeof value === 'string' ? Number(value) : value
  return Number.isFinite(many) ? many : Number.NaN
}

/** A measure the host wrote as `{ state, lexeme }`: its number, or NaN when it says it does not know. */
export const measured = of => (of?.state === 'known' ? number(of.lexeme) : Number.NaN)

/** The tokens of one record, by kind. A kind the record does not carry, or does not know, is NaN. */
export function tokensOf(record) {
  const said = new Map((record?.usage ?? []).map(one => [one.name, one]))
  return Object.fromEntries(KINDS.map(kind => [kind, measured(said.get(kind))]))
}

const add = (sum, value) => (Number.isNaN(value) ? sum : sum + value)

/**
 * What a run of records came to: the three parts of what was read, what it cost, and how much went unmeasured.
 *
 * "Read anew" is what the cache did not hold: the host counts it as input.
 */
export function spent(records) {
  const total = Object.fromEntries(KINDS.map(kind => [kind, 0]))
  const unmeasured = Object.fromEntries(KINDS.map(kind => [kind, 0]))
  let cost = 0
  let costUnmeasured = 0
  let calls = 0
  for (const record of records ?? []) {
    const tokens = tokensOf(record)
    for (const kind of KINDS) {
      if (Number.isNaN(tokens[kind])) unmeasured[kind] += 1
      else total[kind] += tokens[kind]
    }
    const spentHere = measured(record?.cost)
    if (Number.isNaN(spentHere)) costUnmeasured += 1
    else cost += spentHere
    calls += 1
  }
  const read = total['cache-read'] + total.input
  return {
    calls,
    cost,
    costUnmeasured,
    tokens: total,
    unmeasured,
    cacheRead: total['cache-read'],
    cacheWrite: total['cache-write'],
    readAnew: total.input,
    hitShare: read === 0 ? Number.NaN : total['cache-read'] / read,
  }
}

/** Only the records of one model call made for this consumer: a journey often wants the calls of one session. */
export const of = (records, pick) => (records ?? []).filter(record => pick(record))

/** The difference between two runs, kind by kind: what watching the screen added. */
export function added(watching, without) {
  const a = spent(watching)
  const b = spent(without)
  return {
    calls: a.calls - b.calls,
    cost: a.cost - b.cost,
    tokens: Object.fromEntries(KINDS.map(kind => [kind, a.tokens[kind] - b.tokens[kind]])),
    cacheRead: a.cacheRead - b.cacheRead,
    cacheWrite: a.cacheWrite - b.cacheWrite,
    readAnew: a.readAnew - b.readAnew,
  }
}
