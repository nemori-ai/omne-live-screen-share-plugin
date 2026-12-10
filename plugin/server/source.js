// The input source of a call this plugin gives: what the watched window shows while the person speaks.
// The host asks a source by pull; this one has nothing to say when asked, because its entries come the moment a
// sentence ends, handed in through the port `intake` by the plugin's own protocol.
export const SOURCE = 'screen-share.screen'

export function source() {
  return {
    name: SOURCE,
    label: '屏幕',
    // On unless the person turns it off in the call: nothing is handed in until they have picked a window.
    enabled: true,
    // "And this one?" is about what the sentence before pointed at: the latest two go with a handing.
    carry: 2,
    async pull({ cursor }) {
      return { cursor: cursor ?? 0 }
    },
  }
}
