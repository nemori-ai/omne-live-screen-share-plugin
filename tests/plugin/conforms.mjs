// What a value has to be for the host to let it through a rule of this plugin's contract. The host refuses a
// request before any handler runs and an answer before it leaves, and tells neither side why: so the rules are
// checked here, against what the code really sends and answers.

const LEAF = {
  text: value => typeof value === 'string' && value !== '',
  string: value => typeof value === 'string',
  count: value => Number.isSafeInteger(value) && value >= 0,
  boolean: value => typeof value === 'boolean',
}

/** Where a value breaks a rule, as paths from the root; none when the host would let it through. */
export function breaks(rule, value, at = '$') {
  if (rule.kind === 'object') {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return [`${at}: not an object`]
    const unknown = Object.keys(value).filter(key => !Object.hasOwn(rule.fields, key))
    const fields = Object.entries(rule.fields).flatMap(([key, field]) => {
      if (!Object.hasOwn(value, key)) return field.optional === true ? [] : [`${at}.${key}: missing`]
      return breaks(field.rule, value[key], `${at}.${key}`)
    })
    return [...unknown.map(key => `${at}.${key}: not a field of the rule`), ...fields]
  }
  if (rule.kind === 'array') {
    if (!Array.isArray(value)) return [`${at}: not a list`]
    return value.flatMap((each, index) => breaks(rule.item, each, `${at}[${String(index)}]`))
  }
  const allowed = LEAF[rule.kind]
  if (allowed === undefined) return [`${at}: a rule of kind ${String(rule.kind)} this check does not know`]
  return allowed(value) ? [] : [`${at}: ${JSON.stringify(value)} is no ${rule.kind}`]
}
