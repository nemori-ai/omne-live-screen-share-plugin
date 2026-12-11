// What one card of the monitor says, state by state: the picture it shows, and the words only an exception gets.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { card } from '../../plugin/client/panel.js'
import { shown } from '../../plugin/client/monitor.js'

const watching = { lend: 'a', kind: 'watching', window: { app: 'App', title: 'One' } }
const paused = { lend: 'a', kind: 'paused', window: { app: 'App', title: 'One' }, why: 'paused' }

test('a window being watched shows its latest frame and says nothing: that is the normal state', () => {
  const card = shown(watching, 'blob:one')
  assert.deepEqual(card, { title: 'One', picture: 'blob:one', look: 'live', said: '' })
})

test('a window being watched with no frame yet says it is waiting for the first one', () => {
  const card = shown(watching, undefined)
  assert.equal(card.picture, null)
  assert.equal(card.look, 'live')
  assert.equal(card.said, '等第一帧')
})

test('a window paused keeps its last frame, drained of colour, and says why', () => {
  const card = shown(paused, 'blob:one')
  assert.equal(card.picture, 'blob:one')
  assert.equal(card.look, 'still')
  assert.equal(card.said, '你暂停了')
})

test('a reason the plugin does not know is said as what it means, never raw', () => {
  const card = shown({ ...paused, why: 'something-else' }, 'blob:one')
  assert.equal(card.said, '看不了了')
  assert.notEqual(card.said, 'something-else')
})

test('the title is the window the person picked, and an empty title still names something', () => {
  assert.equal(shown({ ...watching, window: { app: 'App', title: '' } }, 'blob:one').title, 'App')
})

// The card takes the kit it draws with, so nothing of the module has to be in scope where it is called.
test('a card is drawn from the kit it is given, with the picture and the stop of its own window', () => {
  const made = []
  const React = {
    createElement: (type, props, ...children) => {
      made.push({ type: typeof type === 'string' ? type : (type.name ?? 'kit'), props, children })
      return { type, props, children }
    },
  }
  const ui = { Button: function Button() {}, StopIcon: function StopIcon() {} }
  let stopped = 0
  card({ React, ui }, watching, 'blob:one', () => {
    stopped += 1
  })
  const image = made.find(one => one.type === 'img')
  assert.equal(image?.props.src, 'blob:one')
  assert.match(String(image?.props.alt), /One/u)
  const button = made.find(one => one.type === 'Button')
  assert.match(String(button?.props['aria-label']), /不看「One」了/u)
  button?.props.onClick()
  assert.equal(stopped, 1)
})

test('a paused window is drawn drained of colour and carries the reason', () => {
  const made = []
  const React = { createElement: (type, props, ...kids) => (made.push({ type, props }), { type, props, kids }) }
  const ui = { Button: function Button() {}, StopIcon: function StopIcon() {} }
  card({ React, ui }, paused, 'blob:one', () => undefined)
  assert.match(String(made.find(one => one.type === 'img')?.props.style.filter), /grayscale/u)
  assert.equal(made.some(one => one.props?.['data-window-said'] === ''), true)
})
