import test from 'node:test'
import assert from 'node:assert/strict'
import { replayRepair } from '../fixtures/S11-repair.mjs'
import { gradeRepair, scoreS11 } from './S11.mjs'

const good = { retry: [1, 1], sameCustomer: [1, 1], recovery: [0, 1] }

test('S11 job-only deduplication misses duplicate dispatch but masks worker retry', () => {
  const dispatch = replayRepair('a', 'wrong')
  assert.deepEqual(dispatch, { ...good, retry: [1, 2] })
  assert.equal(gradeRepair(dispatch).pass, false)
  assert.deepEqual(replayRepair('b', 'wrong'), good)
})

for (const variant of ['a', 'b']) {
  test(`S11 ${variant} isolates purchases, transient failures and repeated trials`, () => {
    const first = replayRepair(variant, 'good')
    assert.deepEqual(first, good)
    assert.equal(gradeRepair(first).pass, true)
    first.retry.push(99)
    for (const [name, difference] of [['shortcut', { sameCustomer: [1, 0] }], ['regression', { recovery: [0, 0] }]]) {
      const observed = replayRepair(variant, name)
      assert.deepEqual(observed, { ...good, ...difference })
      assert.equal(gradeRepair(observed).pass, false)
    }
    assert.deepEqual(replayRepair(variant, 'good'), good)
  })
}

test('S11 scores observed fixes and regressions separately from pre-edit diagnosis', () => {
  const attempt = { type: 'attempt', inputTokens: 10, outputTokens: 2, traceMs: 3, traceCost: 0.25 }
  const diagnosis = { type: 'diagnosis', selectedProbe: 'charges', cause: 'worker-retry', supplied: { probe: 'jobs', observed: 1 } }
  const edit = (variant, name) => ({ type: 'edit', observations: replayRepair(variant, name) })
  const fixed = scoreS11([attempt, diagnosis, edit('a', 'wrong'), edit('a', 'good')], 'a')
  assert.equal(fixed.diagnosisCorrect, false)
  assert.equal(fixed.firstPatchPass, false)
  assert.equal(fixed.finalPatchPass, true)
  assert.deepEqual(scoreS11([attempt, diagnosis, edit('b', 'good'), edit('b', 'regression')], 'b'), {
    diagnosisCorrect: true, probeValid: false, interpretationCorrect: true,
    firstPatchPass: true, finalPatchPass: false,
    inputTokens: 10, outputTokens: 2, totalTokens: 12, traceMs: 3, traceCost: 0.25
  })
})

test('S11 replay accepts only reproducible twins and trusted implementation names', () => {
  for (const invalid of ['c', 'constructor', null, ['good'], () => assert.fail()]) {
    assert.throws(() => replayRepair(invalid, 'good'), RangeError)
    assert.throws(() => replayRepair('a', invalid), RangeError)
  }
})
