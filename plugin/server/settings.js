// What a person can set about this plugin. The words and the default are declared in plugin.json, on the point
// settings.independent; here are the names that declaration is read back by, and what the plugin makes of it.

export const PROVIDER = 'plugin:screen-share'
export const DEFINITION = 'watching'
export const PRESET = 'preset'

/** The preset a call runs under, from what the person set: anything that is not true is the lean one. */
export async function presetOf(ports) {
  const answer = await ports.settings.read({ name: PRESET })
  return answer?.outcome === 'done' && answer.value?.found === true && answer.value.value === true
    ? 'full'
    : 'lean'
}
