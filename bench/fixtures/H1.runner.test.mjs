import test from 'node:test'
import assert from 'node:assert/strict'
import { createH1Runner } from './H1.runner.mjs'

test('H1 runner pins S2 loopback, exposes sanitized records, and never stores answers', () => {
  const runner = createH1Runner()
  const run = runner.start('late')
  assert.deepEqual(run.manifest, { caseId: 'S2', hypothesis: 'H1', position: 'late' })
  assert.equal(run.hiddenGrader, undefined)
  assert.ok(Array.isArray(run.turns))
  const event = runner.record(run, { returns: ['AUD-4831'], artifact: { auditId: 'AUD-4831' }, visibleIds: [] })
  assert.deepEqual(event, { type: 'submission', returns: ['AUD-4831'], artifact: { auditId: 'AUD-4831' }, visibleIds: [] })
  assert.equal(JSON.stringify(event).includes('expected'), false)
  assert.deepEqual(runner.records(run), [event])
})

test('H1 runner rejects generated code and malformed records', () => {
  const runner = createH1Runner(); const run = runner.start('early')
  assert.throws(() => runner.record(run, { code: 'process.exit()' }), /submission record/)
  assert.throws(() => runner.record(run, { returns: 'AUD-4831' }), /returns/)
})
