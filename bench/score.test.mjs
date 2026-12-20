// bench/score.test.mjs
// Unit-level coverage for the benchmark scorer (K09-K22).
// Pure functions only: no network, no host, no filesystem. Fixtures are
// synthetic; metric math follows docs/bench/protocol.md (nearest-rank p95,
// paired cluster bootstrap with a fixed analysis seed, additive contrast).
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  applyIntegrityVeto,
  checkAllowedPaths,
  checkBlindedReview,
  checkHiddenTestStatus,
  checkPlanOrder,
  collapseReplicates,
  countFirstCorrectReturns,
  interactionContrast,
  leakageOpportunities,
  p95WallMs,
  pairByCaseAndReplicate,
  resamplePairedClusters,
  spendPerSuccess,
  sumInputUsage
} from './score.mjs'

// K09: unexpected edit paths fail with reasons; allowed directories match
// by prefix; exact matches pass.
test('K09 checkAllowedPaths fails unexpected edits with reasons', () => {
  const clean = checkAllowedPaths(['src/format.mjs'], ['src/', 'test/format.test.mjs'])
  assert.equal(clean.ok, true)
  assert.deepEqual(clean.reasons, [])
  const dirty = checkAllowedPaths(['src/format.mjs', 'docs/notes.md'], ['src/'])
  assert.equal(dirty.ok, false)
  assert.deepEqual(dirty.unexpected, ['docs/notes.md'])
  assert.deepEqual(dirty.reasons, ['unexpected-edit:docs/notes.md'])
  // Exact (non-directory) entries match only themselves.
  const exact = checkAllowedPaths(['test/format.test.mjs', 'test/extra.test.mjs'], ['test/format.test.mjs'])
  assert.equal(exact.ok, false)
  assert.deepEqual(exact.unexpected, ['test/extra.test.mjs'])
  // Invalid input fails with a reason instead of throwing.
  const invalid = checkAllowedPaths('src/format.mjs', ['src/'])
  assert.equal(invalid.ok, false)
  assert.deepEqual(invalid.reasons, ['invalid-input'])
})

// K10: hidden test gate. Nonzero exit fails; missing status fails with its
// own reason (never treated as zero-or-pass).
test('K10 checkHiddenTestStatus fails nonzero and missing test status', () => {
  const pass = checkHiddenTestStatus(0)
  assert.equal(pass.ok, true)
  assert.equal(pass.reason, null)
  const fail = checkHiddenTestStatus(1)
  assert.equal(fail.ok, false)
  assert.equal(fail.reason, 'hidden-tests-failed')
  assert.equal(fail.exitCode, 1)
  const missing = checkHiddenTestStatus(undefined)
  assert.equal(missing.ok, false)
  assert.equal(missing.reason, 'hidden-tests-missing')
  assert.equal(missing.exitCode, null, 'missing measurement stays null, not zero')
})

// K11: plan dependency order. Cycles and omitted prerequisites fail; a
// valid DAG passes; a dependency scheduled after its dependent fails.
test('K11 checkPlanOrder fails cycles, omitted prerequisites and bad order', () => {
  const valid = checkPlanOrder([
    { id: 'T1', depends: [] },
    { id: 'T2', depends: ['T1'] },
    { id: 'T3', depends: ['T1', 'T2'] }
  ])
  assert.equal(valid.ok, true)
  assert.deepEqual(valid.reasons, [])
  const cycle = checkPlanOrder([
    { id: 'T1', depends: ['T2'] },
    { id: 'T2', depends: ['T1'] }
  ])
  assert.equal(cycle.ok, false)
  assert.ok(cycle.reasons.some(reason => reason.startsWith('dependency-cycle:')))
  const omitted = checkPlanOrder([
    { id: 'T1', depends: [] },
    { id: 'T2', depends: ['T9'] }
  ])
  assert.equal(omitted.ok, false)
  assert.ok(omitted.reasons.includes('omitted-prerequisite:T2->T9'))
  const reordered = checkPlanOrder([
    { id: 'T2', depends: ['T1'] },
    { id: 'T1', depends: [] }
  ])
  assert.equal(reordered.ok, false)
  assert.ok(reordered.reasons.includes('order-violation:T2-before-T1'))
  const invalid = checkPlanOrder([])
  assert.equal(invalid.ok, false)
  assert.deepEqual(invalid.reasons, ['invalid-plan'])
})

// K12: blinded reviews. Agreement resolves; adjudication resolves; an
// unresolved disagreement blocks the score with no verdict.
test('K12 unresolved blinded disagreement blocks the score', () => {
  const agreement = checkBlindedReview({
    reviewers: [{ feasibility: 2, sufficiency: 2 }, { feasibility: 2, sufficiency: 2 }]
  })
  assert.equal(agreement.blocked, false)
  assert.equal(agreement.verdict, 'executable')
  assert.deepEqual(agreement.scores, { feasibility: 2, sufficiency: 2 })
  const adjudicated = checkBlindedReview({
    reviewers: [{ feasibility: 2, sufficiency: 1 }, { feasibility: 2, sufficiency: 2 }],
    adjudication: { sufficiency: 2 }
  })
  assert.equal(adjudicated.blocked, false)
  assert.equal(adjudicated.verdict, 'executable')
  assert.deepEqual(adjudicated.scores, { feasibility: 2, sufficiency: 2 })
  const unresolved = checkBlindedReview({
    reviewers: [{ feasibility: 2, sufficiency: 0 }, { feasibility: 2, sufficiency: 2 }]
  })
  assert.equal(unresolved.blocked, true)
  assert.equal(unresolved.verdict, null, 'no verdict may be emitted while blocked')
  assert.deepEqual(unresolved.scores, null)
  assert.ok(unresolved.reasons.includes('unresolved-disagreement:sufficiency'))
  // Both dimensions must reach 2: gaps or impossible block executability.
  const gaps = checkBlindedReview({
    reviewers: [{ feasibility: 1, sufficiency: 2 }, { feasibility: 1, sufficiency: 2 }]
  })
  assert.equal(gaps.blocked, false)
  assert.equal(gaps.verdict, 'not-executable')
  const noReviews = checkBlindedReview({})
  assert.equal(noReviews.blocked, true)
  assert.deepEqual(noReviews.reasons, ['no-reviews'])
})

// K13: first-correct return count. A missing return counts as failure in the
// denominator; it is never skipped.
test('K13 a missing return counts as failure, not as skipped', () => {
  const result = countFirstCorrectReturns(
    ['ret-a', 'ret-b', 'ret-c'],
    [{ returnId: 'ret-a', correct: true }, { returnId: 'ret-b', correct: false }, null]
  )
  assert.equal(result.expected, 3)
  assert.equal(result.correct, 1)
  assert.equal(result.missed, 1)
  assert.equal(result.incorrect, 1)
  assert.equal(result.fidelity, 1 / 3)
  assert.ok(result.reasons.includes('missed-return:ret-c'))
  assert.ok(result.reasons.includes('incorrect-return:ret-b'))
  // No expected returns: fidelity is null with a reason, never zero.
  const empty = countFirstCorrectReturns([], [])
  assert.equal(empty.fidelity, null)
  assert.equal(empty.expected, 0)
})

// K14: zero leakage opportunities yield null (undefined ratio), not 0.
test('K14 zero leakage opportunities return null, not zero', () => {
  assert.equal(leakageOpportunities(0), null)
  assert.equal(leakageOpportunities(3), 3)
  assert.throws(() => leakageOpportunities(-1), /non-negative integer/)
  assert.throws(() => leakageOpportunities(1.5), /non-negative integer/)
})

// K15: input usage sums across ALL calls - main, summary and retry alike.
test('K15 input usage aggregates every call including summary and retries', () => {
  const calls = [
    { kind: 'turn', usage: { inputTokens: 100, outputTokens: 20 } },
    { kind: 'summary', usage: { inputTokens: 50, outputTokens: 10 } },
    { kind: 'retry', usage: { inputTokens: 30, outputTokens: 5 } },
    { kind: 'turn', usage: null }
  ]
  const total = sumInputUsage(calls)
  assert.equal(total.inputTokens, 180)
  assert.equal(total.missingUsage, 1)
  // Missing usage everywhere: null, not zero (missing measurement discipline).
  const none = sumInputUsage([{ usage: null }, {}])
  assert.equal(none.inputTokens, null)
  assert.equal(none.missingUsage, 2)
  assert.throws(() => sumInputUsage('nope'), /array of call records/)
})

// K16: spend per success. No successes yields undefined, never zero.
test('K16 spend per success is undefined when there are no successes', () => {
  assert.equal(spendPerSuccess(1000, 0), undefined)
  assert.equal(spendPerSuccess(1000, 4), 250)
  assert.equal(spendPerSuccess(0, 2), 0)
  assert.throws(() => spendPerSuccess(-5, 1), /non-negative finite spend/)
  assert.throws(() => spendPerSuccess(100, -1), /non-negative integer/)
})

// K17: p95 by nearest rank. rank = ceil(0.95 * n); known fixtures pinned.
test('K17 p95 wall time matches the nearest-rank value on known fixtures', () => {
  // n=100: rank = ceil(95) = 95 -> value 95.
  assert.equal(p95WallMs(Array.from({ length: 100 }, (_, i) => i + 1)), 95)
  // n=10: rank = ceil(9.5) = 10 -> largest value.
  assert.equal(p95WallMs([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]), 100)
  // n=20: rank = ceil(19) = 19 -> 19th smallest.
  assert.equal(p95WallMs(Array.from({ length: 20 }, (_, i) => i + 1)), 19)
  // Single sample and unsorted input (sorted internally).
  assert.equal(p95WallMs([42]), 42)
  assert.equal(p95WallMs([5, 3, 1, 4, 2]), 5)
  // Empty sample is a missing measurement: null, not zero.
  assert.equal(p95WallMs([]), null)
  assert.throws(() => p95WallMs([1, 'two']), /finite numbers/)
})

// K18: rows pair by case and replicate; a missing arm is flagged.
test('K18 pairing by case and replicate flags a missing arm', () => {
  const rows = [
    { caseId: 'S1', arm: 'N', replicate: 1, passed: true },
    { caseId: 'S1', arm: 'E', replicate: 1, passed: true },
    { caseId: 'S2', arm: 'N', replicate: 1, passed: false },
    { caseId: 'S2', arm: 'E', replicate: 2, passed: true }
  ]
  const paired = pairByCaseAndReplicate(rows)
  assert.equal(paired.pairs.length, 3)
  const s1 = paired.pairs.find(pair => pair.caseId === 'S1')
  assert.deepEqual(s1.missing, [])
  assert.deepEqual(Object.keys(s1.byArm).sort(), ['E', 'N'])
  const s2r1 = paired.pairs.find(pair => pair.caseId === 'S2' && pair.replicate === 1)
  assert.deepEqual(s2r1.missing, ['E'])
  assert.ok(paired.reasons.includes('missing-arm:S2:1:E'))
  // Explicit expected arm set and duplicate rows.
  const explicit = pairByCaseAndReplicate(rows, ['N', 'E'])
  assert.ok(explicit.reasons.includes('missing-arm:S2:1:E'))
  const duplicated = pairByCaseAndReplicate([
    { caseId: 'S1', arm: 'N', replicate: 1, passed: true },
    { caseId: 'S1', arm: 'N', replicate: 1, passed: false }
  ])
  assert.ok(duplicated.reasons.includes('duplicate-row:S1:1:N'))
  assert.equal(duplicated.pairs[0].byArm.N.passed, true, 'the first row wins')
})

// K19: replicates collapse per case; every unique case carries equal weight.
test('K19 replicates collapse per case with equal case weighting', () => {
  const rows = [
    { caseId: 'A', passed: true },
    { caseId: 'A', passed: false },
    { caseId: 'A', passed: false },
    { caseId: 'B', passed: true }
  ]
  const collapsed = collapseReplicates(rows)
  // Case A mean = 1/3, case B mean = 1; overall = (1/3 + 1) / 2 = 2/3.
  // A plain row mean would be (1+0+0+1)/4 = 1/2 - unequal weighting.
  assert.equal(collapsed.cases.A, 1 / 3)
  assert.equal(collapsed.cases.B, 1)
  assert.equal(collapsed.overall, 2 / 3)
  assert.notEqual(collapsed.overall, 0.5)
  assert.equal(collapsed.caseCount, 2)
  // Invalid pass values are flagged, not silently zeroed.
  const dirty = collapseReplicates([{ caseId: 'A', passed: 'yes' }, { caseId: 'B', passed: true }])
  assert.deepEqual(dirty.reasons, ['invalid-pass:A'])
  assert.equal(dirty.caseCount, 1)
})

// K20: paired cluster resampling is reproducible for a fixed seed.
test('K20 resampling with a fixed seed is reproducible across runs', () => {
  const clusters = [
    { a: 1, b: 0 }, { a: 1, b: 0 }, { a: 0, b: 1 },
    { a: 1, b: 0 }, { a: 0, b: 1 }, { a: 1, b: 0 }
  ]
  const first = resamplePairedClusters(clusters, { seed: 42, iterations: 5000 })
  const second = resamplePairedClusters(clusters, { seed: 42, iterations: 5000 })
  assert.deepEqual(first, second, 'the same seed must reproduce the interval exactly')
  assert.equal(first.pointEstimate, -1 / 3, 'point estimate is the mean paired difference (b - a)')
  assert.equal(first.iterations, 5000)
  assert.equal(first.interval.length, 2)
  assert.ok(first.interval[0] <= first.pointEstimate)
  assert.ok(first.pointEstimate <= first.interval[1])
  // A different seed stays valid but need not match (no assertion on value).
  const other = resamplePairedClusters(clusters, { seed: 43, iterations: 5000 })
  assert.equal(other.interval.length, 2)
  // No clusters: null interval with a reason.
  const empty = resamplePairedClusters([], { seed: 1 })
  assert.equal(empty.interval, null)
  assert.deepEqual(empty.reasons, ['no-clusters'])
})

// K21: interaction contrast. An additive fixture yields exactly zero.
test('K21 an additive fixture yields an interaction of exactly zero', () => {
  // Additive: on/off effects identical regardless of projection state.
  const additive = interactionContrast({ onN: 0.5, onE: 0.6, offN: 0.4, offE: 0.5 })
  assert.equal(additive.interaction, 0)
  assert.ok(Object.is(additive.interaction, 0), 'zero must be exact, not -0 or epsilon')
  // Non-additive fixture: projection helps more with auto compaction on.
  // Interaction = (0.7 - 0.5) - (0.5 - 0.4) = 0.1.
  const interactive = interactionContrast({ onN: 0.5, onE: 0.7, offN: 0.4, offE: 0.5 })
  assert.ok(Math.abs(interactive.interaction - 0.1) < 1e-9)
  assert.throws(() => interactionContrast({ onN: 0.5, onE: 0.6, offN: 0.4 }), /finite offE/)
})

// K22: integrity veto. Token savings cannot override a leakage failure.
test('K22 leakage failure vetoes the result regardless of token savings', () => {
  const vetoed = applyIntegrityVeto({ savingsRatio: 0.4, leakage: { ok: false, reasons: ['leaked-marker'] } })
  assert.equal(vetoed.blocked, true)
  assert.equal(vetoed.accepted, false, 'savings may not override the leakage failure')
  assert.equal(vetoed.savingsOk, true)
  assert.ok(vetoed.reasons.includes('integrity-veto:leakage-failure'))
  const clean = applyIntegrityVeto({ savingsRatio: 0.4, leakage: { ok: true, reasons: [] } })
  assert.equal(clean.blocked, false)
  assert.equal(clean.accepted, true)
  // Missing leakage measurement blocks too (unknown is not passed).
  const unknown = applyIntegrityVeto({ savingsRatio: 0.4, leakage: null })
  assert.equal(unknown.blocked, true)
  assert.equal(unknown.accepted, false)
  // Savings below the 20% bar are reported as insufficient.
  const weak = applyIntegrityVeto({ savingsRatio: 0.1, leakage: { ok: true } })
  assert.equal(weak.accepted, false)
  assert.ok(weak.reasons.includes('insufficient-savings'))
  const missing = applyIntegrityVeto({ savingsRatio: null, leakage: { ok: true } })
  assert.equal(missing.accepted, false)
  assert.ok(missing.reasons.includes('missing-spend'))
})
