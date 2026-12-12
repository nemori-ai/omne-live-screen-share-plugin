// What a person can set about this plugin. The words and the default are declared in plugin.json, on the point
// settings.independent; here are the names that declaration is read back by, and what the plugin makes of it.

/** The provider and the definition this plugin's declaration is under, as the manifest writes them. */
export const PROVIDER = 'plugin:screen-share'
export const DEFINITION = 'watching'

/** The item the code reads back. */
export const PRESET = 'preset'

/** The presets a person can pick, cheapest first; the names the kernel knows them by. */
export const PRESETS = ['lean', 'full', 'prime']

/** The preset a call runs under, from what the person set: anything that is none of them is the lean one. */
export async function presetOf(ports) {
  const answer = await ports.settings.read({ name: PRESET })
  const set = answer?.outcome === 'done' && answer.value?.found === true ? answer.value.value : undefined
  return PRESETS.includes(set) ? set : 'lean'
}
