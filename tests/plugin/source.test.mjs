// What the plugin declares as its input source of a call: the host reads these fields as they are.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SOURCE, source } from '../../plugin/server/source.js'

test('the source is named <plugin>.<name>, is on until the person turns it off, and carries the latest two', () => {
  const { pull, ...declared } = source()
  assert.deepEqual(declared, { name: 'screen-share.screen', label: '屏幕', enabled: true, carry: 2 })
  assert.equal(SOURCE, declared.name)
  assert.equal(typeof pull, 'function')
})

test('asked by pull it gives no entry and keeps the cursor it was given: its entries are handed in at once', async () => {
  assert.deepEqual(await source().pull({ cursor: 7 }), { cursor: 7 })
  assert.deepEqual(await source().pull({}), { cursor: 0 })
})
