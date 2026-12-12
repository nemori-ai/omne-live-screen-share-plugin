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

/** What a note says when a window the agent was waiting on has held still for as long as it asked. */
export const wentStill = ({ window, seconds, id }) =>
  `[screen] 「${window}」已经 ${String(seconds)} 秒没有变化了（你等的第 ${String(id)} 件）。` +
  '这只是说画面停了；是不是你等的那件事完了，看过屏幕再说。'

/** What a note says when a place the agent marked could not be drawn: it must say where in words instead. */
export const couldNotDraw = why =>
  `[screen] 你刚标的那一处没能画在对方的屏幕上（${why}）。改用说的，把位置说清楚。`

/** What a note says when a window the agent was waiting on is no longer shared, so it can never be told. */
export const noLongerShared = ({ window, id }) =>
  `[screen] 「${window}」不再共享了，你等的第 ${String(id)} 件不会有结果了。`
