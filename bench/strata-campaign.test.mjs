import test from 'node:test'
import assert from 'node:assert/strict'
import {prepare, loadState, saveState} from './strata-campaign.mjs'

test('prepare emits immutable complete research manifest', () => {
  const manifest = prepare()
  assert.equal(manifest.cells.length, 35)
  assert.equal(manifest.suiteVersion, 'h1-h10-reviewed-v2')
  assert.match(manifest.digest, /^[a-f0-9]{64}$/)
  assert.ok(manifest.cells.every(c => c.h && c.caseId && c.arm && c.replicate === 0))
})

test('state resumes only with the same manifest digest', () => {
  const manifest = prepare()
  const path = '/tmp/edgeforge-strata-test/state.json'
  saveState(path, manifest, [])
  assert.deepEqual(loadState(path, manifest.digest).records, [])
  assert.throws(() => loadState(path, 'bad'), /state manifest mismatch/)
})
