// The opener extension: rewrites a live call's startup instructions to describe what this plugin gives the worker.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BRIEF, BUILTIN, opener } from '../../plugin/server/opener.js'

test('opener rewrites the startup instructions with the shared-screen brief', async () => {
  const ext = opener()
  assert.equal(ext.name, BUILTIN)
  const out = await ext.invoke({ subject: { voice: null, instructions: 'Base instructions.' } })
  assert.deepEqual(out, {
    kind: 'output',
    value: {
      kind: 'rewrite',
      subject: { voice: null, instructions: `Base instructions.\n\n${BRIEF}` },
    },
  })
})

test('opener observes without failing when the subject carries no string instructions', async () => {
  const ext = opener()
  assert.deepEqual(await ext.invoke({ subject: {} }), { kind: 'output', value: { kind: 'observed' } })
  assert.deepEqual(await ext.invoke({}), { kind: 'output', value: { kind: 'observed' } })
})
