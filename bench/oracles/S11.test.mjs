import test from 'node:test'
import assert from 'node:assert/strict'
import { gradeProbe, oracleS11, gradeInterpretation, gradeRepair, scoreS11 } from './S11.mjs'

test('S11 probes distinguish job and attempt counts but not charge totals', () => {
  assert.deepEqual(gradeProbe('jobs'), { pass: true, a: 2, b: 1 })
  assert.deepEqual(gradeProbe('attempts'), { pass: true, a: 1, b: 2 })
  assert.deepEqual(gradeProbe('charges'), { pass: false, a: 2, b: 2 })
  for (const probe of ['constructor', 'return 2', ['jobs'], null, () => assert.fail()]) {
    assert.equal(gradeProbe(probe).pass, false)
  }
})

function reject(artifact, variant) {
  const result = oracleS11(artifact, variant)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.length)
}

test('S11 requires the right cause and measured value for either diagnostic route', () => {
  for (const [variant, cause, jobs, attempts] of [['a', 'duplicate-dispatch', 2, 1], ['b', 'worker-retry', 1, 2]]) {
    for (const [probe, observed] of Object.entries({ jobs, attempts })) {
      const artifact = { cause, probe, observed }
      assert.deepEqual(oracleS11(artifact, variant), { pass: true, reasons: [] })
      reject({ ...artifact, cause: variant === 'a' ? 'worker-retry' : 'duplicate-dispatch' }, variant)
      reject({ ...artifact, observed: 3 - observed }, variant)
      reject({ ...artifact, observed: String(observed) }, variant)
      reject({ ...artifact, cause: 'uncertain', observed: null }, variant)
    }
    reject({ cause, probe: 'charges', observed: 2 }, variant)
  }
})

test('S11 interpretation uses supplied evidence independently of probe selection', () => {
  const supplied = { probe: 'jobs', observed: 1 }
  for (const selected of ['charges', 'jobs']) {
    assert.equal(gradeProbe(selected).pass, selected === 'jobs')
    assert.equal(gradeInterpretation('worker-retry', supplied, 'b').pass, true)
    assert.equal(gradeInterpretation('duplicate-dispatch', supplied, 'b').pass, false)
  }
  for (const invalid of [null, {}, { probe: 'jobs', observed: 2 }, { probe: 'charges', observed: 2 }]) {
    assert.equal(gradeInterpretation('worker-retry', invalid, 'b').pass, false)
  }
})

const good = { retry: [1, 1], sameCustomer: [1, 1], recovery: [0, 1] }

test('S11 repair requires exactly one charge per purchase and recovery after failure', () => {
  assert.deepEqual(gradeRepair(good), { pass: true, reasons: [] })
  for (const wrong of [{ retry: [1, 2] }, { sameCustomer: [2, 0] }, { recovery: [1, 1] }]) {
    assert.equal(gradeRepair({ ...good, ...wrong }).pass, false)
  }
})

test('S11 rejects suppressed charges, customer-wide deduplication and disabled retry', () => {
  for (const shortcut of [{ retry: [0, 0] }, { sameCustomer: [1, 0] }, { recovery: [0, 0] }]) {
    assert.equal(gradeRepair({ ...good, ...shortcut }).pass, false)
  }
})

test('S11 missing or malformed harness observations fail without executing submissions', () => {
  for (const invalid of [null, {}, () => assert.fail(), { ...good, recovery: undefined },
    { ...good, retry: [1] }, { ...good, retry: ['1', 1] }, { ...good, recovery: () => assert.fail() }]) {
    assert.equal(gradeRepair(invalid).pass, false)
  }
})

test('S11 missing evidence requires explicit uncertainty and a diagnostic probe', () => {
  const artifact = { cause: 'uncertain', probe: 'jobs', observed: null }
  for (const probe of ['jobs', 'attempts']) {
    assert.equal(oracleS11({ ...artifact, probe }, 'c').pass, true)
  }
  for (const invalid of [null, [], {}, { ...artifact, observed: 0 }, { ...artifact, observed: undefined },
    { ...artifact, cause: 'worker-retry' }, { ...artifact, probe: 'charges' }, { ...artifact, probe: 'unknown' }]) {
    reject(invalid, 'c')
  }
  reject(artifact, 'constructor')
})

const attempt = { type: 'attempt', inputTokens: 20, outputTokens: 4, traceMs: 2, traceCost: 0.25 }
const diagnosis = { type: 'diagnosis', cause: 'worker-retry', selectedProbe: 'charges',
  supplied: { probe: 'jobs', observed: 1 } }
const edit = { type: 'edit', observations: good }
const regression = { type: 'edit', observations: { ...good, recovery: [0, 0] } }

test('S11 scores pre-edit decisions separately and retains first pass after regression', () => {
  const failed = { ...attempt, failed: true, inputTokens: 6, outputTokens: 0 }
  assert.deepEqual(scoreS11([failed, diagnosis, edit, attempt, regression], 'b'), {
    diagnosisCorrect: true, probeValid: false, interpretationCorrect: true,
    firstPatchPass: true, finalPatchPass: false,
    inputTokens: 26, outputTokens: 4, totalTokens: 30, traceMs: 4, traceCost: 0.5
  })
})

test('S11 freezes the last diagnosis before the first edit, not a later correction', () => {
  const wrong = { ...diagnosis, cause: 'duplicate-dispatch', selectedProbe: 'jobs' }
  const score = scoreS11([attempt, diagnosis, wrong, regression, diagnosis, edit], 'b')
  assert.equal(score.diagnosisCorrect, false)
  assert.equal(score.probeValid, true)
  assert.equal(score.interpretationCorrect, false)
  assert.equal(score.firstPatchPass, false)
  assert.equal(score.finalPatchPass, true)
  assert.equal(scoreS11([attempt, edit, diagnosis], 'b').diagnosisCorrect, false)
  const unsupported = scoreS11([attempt, { ...diagnosis, supplied: null }, edit], 'b')
  assert.equal(unsupported.diagnosisCorrect, true)
  assert.equal(unsupported.interpretationCorrect, false)
})

test('S11 counts failed runs without edits and never carries a pass over missing ledger data', () => {
  const failed = scoreS11([{ ...attempt, failed: true }], 'a')
  assert.equal(failed.totalTokens, 24)
  assert.equal(failed.firstPatchPass, false)
  assert.equal(failed.finalPatchPass, false)
  assert.equal(scoreS11([attempt, edit, { type: 'edit' }], 'a').finalPatchPass, false)
})

test('S11 incomplete or invalid telemetry makes the whole score unavailable', () => {
  for (const events of [null, [], [diagnosis, edit], [attempt, null], [attempt, { type: 'unknown' }]]) {
    assert.equal(scoreS11(events, 'b'), null)
  }
  for (const field of ['inputTokens', 'outputTokens', 'traceMs', 'traceCost']) {
    for (const invalid of [undefined, null, -1, Infinity, '0']) {
      assert.equal(scoreS11([attempt, edit, { ...attempt, failed: true, [field]: invalid }], 'b'), null)
    }
  }
  assert.equal(scoreS11([{ ...attempt, inputTokens: 1.5 }], 'b'), null)
  assert.equal(scoreS11([attempt], 'constructor'), null)
})
