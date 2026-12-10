// What becomes of the entries handed into the call. An entry the call says it did not take has its words put in
// front of the next one. An entry whose answer is not known is handed again under the same request, so the call
// knows it for the same entry; it is never put into another entry, because the call may hold it already.

/** Nothing waits and nothing is owed. */
export const NOTHING = Object.freeze({ unsaid: '', owed: undefined })

/** One answer: a give that throws did not say, so its answer is not known. */
const asked = (give, entry) => give(entry).catch(() => ({ fate: 'unknown', why: '' }))

/** Hands an entry, and once more under the same request when the answer is not known. */
async function settled(give, entry) {
  const first = await asked(give, entry)
  return first.fate === 'unknown' ? asked(give, entry) : first
}

/**
 * Hands one entry into the call after what is owed. `give` takes `{ request, text, contents }` and answers
 * `{ fate: 'taken' | 'refused' | 'unknown', why }`. Answers the state after, the fate of this entry, and `lost`:
 * the request of an owed entry that was let go with its answer still not known.
 */
export async function handedOver(state, entry, give) {
  let { unsaid } = state
  let lost
  if (state.owed !== undefined) {
    const before = await asked(give, state.owed)
    if (before.fate === 'refused') unsaid = unsaid === '' ? state.owed.text : `${unsaid}\n${state.owed.text}`
    if (before.fate === 'unknown') lost = state.owed.request
  }
  const whole = unsaid === '' ? entry : { ...entry, text: `${unsaid}\n${entry.text}` }
  const { fate, why } = await settled(give, whole)
  const after =
    fate === 'taken'
      ? NOTHING
      : fate === 'refused'
        ? { unsaid: whole.text, owed: undefined }
        : { unsaid: '', owed: whole }
  return { state: after, fate, why, ...(lost !== undefined && { lost }) }
}
