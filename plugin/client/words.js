// What a person reads of a reason. The reasons come from the host and from the device in its own words; this
// says them in the person's. A reason this plugin does not know is not shown raw: it says only what it means.

const WATCHING = {
  'page-let-go': '这个页签离开了',
  'not-lent': '没能开始看',
  'person-did-not-pick': '你没有点窗口',
  paused: '你暂停了',
  ended: '结束了',
  failed: '取画面出了问题',
  'no-permission': '系统没有允许读屏幕',
  'window-closed': '那个窗口关了',
  closed: '那个窗口关了',
  gone: '那个窗口不在了',
  'not-shareable': '这个窗口不让看',
}

const HANDING = [
  ['too-fast', '说得太快，这一句并进下一句'],
  ['source-off', '你在通话里关掉了它'],
  ['no-call', '这通已经不在了'],
  ['not-its-source', '这一项没有开'],
  ['invalid', '这一条的形状不对'],
]

/** Why the watching stopped or paused, in the person's words. */
export const whyWatching = why => WATCHING[why] ?? '看不了了'

/** Why an entry did not go into the call, in the person's words; an answer of no known kind says only that. */
export function whyNotHanded(why) {
  const known = HANDING.find(([code]) => why.startsWith(code))
  return known === undefined ? '没有交进去' : known[1]
}
