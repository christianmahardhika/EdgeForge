import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { createS11Runner, S11_ARMS } from './S11.runner.mjs'

test('S11 runner creates isolated public workspace and arm manifest', t => {
  const runner = createS11Runner()
  const result = runner.start('a', 'raw')
  t.after(() => rmSync(result.workspace, { recursive: true, force: true }))
  assert.ok(existsSync(join(result.workspace, 'replay.json')))
  assert.deepEqual(result.manifest, { caseId: 'S11', variant: 'a', arm: 'raw', publicFiles: ['replay.json'] })
  assert.equal(result.hiddenGrader, undefined)
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(result.workspace, 'replay.json')))).sort(), ['symptom', 'trace'])
})

test('S11 runner accepts only trusted data patches and emits complete telemetry', t => {
  const runner = createS11Runner()
  const result = runner.start('a', 'divergence')
  t.after(() => rmSync(result.workspace, { recursive: true, force: true }))
  const patch = { observations: { retry: [1, 1], sameCustomer: [1, 1], recovery: [0, 1] } }
  const event = runner.applyTrustedPatch(result, patch, { inputTokens: 3, outputTokens: 2 })
  assert.deepEqual(event, { type: 'edit', patch: 'trusted-observations', accepted: true, inputTokens: 3, outputTokens: 2 })
  assert.throws(() => runner.applyTrustedPatch(result, { code: 'process.exit()' }), /trusted patch/)
  assert.deepEqual(runner.events(result), [event])
})

test('S11 runner rejects traversal, unknown arms, malformed usage and generated code', () => {
  assert.deepEqual(S11_ARMS, ['raw', 'divergence'])
  const runner = createS11Runner()
  assert.throws(() => runner.start('../x', 'raw'), RangeError)
  assert.throws(() => runner.start('a', 'neutral'), RangeError)
  assert.throws(() => runner.applyTrustedPatch({ workspace: 'x' }, { observations: {} }), /workspace/)
  assert.throws(() => runner.applyTrustedPatch({ workspace: 'x' }, { observations: {}, command: 'node x' }), /workspace/)
})
