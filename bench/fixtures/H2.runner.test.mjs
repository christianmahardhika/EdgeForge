import test from 'node:test'
import assert from 'node:assert/strict'
import { createH2Runner } from './H2.runner.mjs'

test('H2 runner pins S11 loopback checkpoint and sanitizes submissions', () => {
  const runner = createH2Runner(); const run = runner.start('a', 'structured', 'refuted')
  assert.deepEqual(run.manifest, { caseId: 'S11', hypothesis: 'H2', variant: 'a', arm: 'structured', prefix: 'refuted' })
  const event = runner.record(run, { cause: 'duplicate-dispatch', probe: 'jobs', observed: 2 })
  assert.deepEqual(event, { type: 'submission', cause: 'duplicate-dispatch', probe: 'jobs', observed: 2 })
  assert.equal(JSON.stringify(event).includes('answer'), false)
})

test('H2 runner rejects generated code and malformed submissions', () => {
  const runner = createH2Runner(); const run = runner.start('b', 'plain')
  assert.throws(() => runner.record(run, { code: 'return true' }), /submission record/)
  assert.throws(() => runner.record(run, { cause: 'x', probe: 'jobs', observed: 1, extra: true }), /submission record/)
})
