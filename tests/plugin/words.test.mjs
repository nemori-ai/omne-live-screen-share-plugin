// A reason a person reads: the ones this plugin knows, and the ones it does not.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { noLongerShared, wentStill, whyNotHanded, whyWatching } from '../../plugin/client/words.js'

for (const [why, said] of [
  ['paused', '你暂停了'],
  ['person-did-not-pick', '你没有点窗口'],
  ['failed', '取画面出了问题'],
  ['window-closed', '那个窗口关了'],
  ['closed', '那个窗口关了'],
  ['gone', '那个窗口不在了'],
  ['not-shareable', '这个窗口不让看'],
])
  test(`watching stopped for ${why} reads as ${said}`, () => assert.equal(whyWatching(why), said))

test('a reason for stopping that this plugin does not know says only what it means', () => {
  assert.equal(whyWatching('NSScreenCaptureKitError-3801'), '看不了了')
  assert.equal(whyWatching(''), '看不了了')
})

for (const [why, said] of [
  ['too-fast: wait 400 ms', '说得太快，这一句并进下一句'],
  ['source-off: the person turned it off', '你在通话里关掉了它'],
  ['no-call: this session has no call open that the caller is in', '这通已经不在了'],
  ['invalid: the entry names content', '这一条的形状不对'],
])
  test(`an entry refused with ${why.split(':')[0]} reads as ${said}`, () =>
    assert.equal(whyNotHanded(why), said))

test('a refusal of no known kind is not shown raw: it says only that it did not go in', () => {
  assert.equal(whyNotHanded('ETIMEDOUT at socket.ts:88'), '没有交进去')
  assert.equal(whyNotHanded('no answer'), '没有交进去')
})

test('being told a window went still says what was seen, not what it means', () => {
  const said = wentStill({ window: 'Terminal', seconds: 20, id: 1 })
  assert.match(said, /「Terminal」已经 20 秒没有变化了/u)
  assert.match(said, /第 1 件/u)
  assert.match(said, /是不是你等的那件事完了，看过屏幕再说/u)
})

test('a window that stopped being shared is said to be over, not left waiting', () => {
  assert.equal(noLongerShared({ window: 'Terminal', id: 2 }), '[screen] 「Terminal」不再共享了，你等的第 2 件不会有结果了。')
})
