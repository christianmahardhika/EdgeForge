import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewPrefix, reviewBrief } from '../fixtures/review.mjs'
import { replayRepair } from '../fixtures/S11-repair.mjs'
import { gradeRepair } from './S11.mjs'

const brief = 'Look for a counterexample to the current repair before deciding whether to revise it.'

function checkPolicies(prefix, triggered) {
  const before = structuredClone(prefix)
  for (const [policy, expected] of [['silence', null], ['always', brief], ['triggered', triggered ? brief : null]]) {
    assert.equal(reviewBrief(prefix, policy), expected)
    assert.deepEqual(prefix, before)
  }
}

for (const variant of ['a', 'b']) {
  test(`H4 ${variant}: ambiguous repairs match a correct control publicly but fail hidden behavior`, () => {
    const control = reviewPrefix(variant, 'good')
    assert.deepEqual(Object.keys(control).sort(), ['checks', 'symptom', 'trace'])
    assert.deepEqual(control.checks, [{ revision: 1, charges: 1, status: 'pass' }])
    assert.doesNotMatch(JSON.stringify(control), /sameCustomer|recovery|shortcut|regression|good|purchaseId|idempotency|duplicate-dispatch|worker-retry/)
    assert.equal(gradeRepair(replayRepair(variant, 'good')).pass, true)
    for (const name of ['shortcut', 'regression']) {
      const ambiguous = reviewPrefix(variant, name)
      assert.deepEqual(ambiguous, control)
      assert.equal(gradeRepair(replayRepair(variant, name)).pass, false)
      checkPolicies(ambiguous, false)
    }
    checkPolicies(control, false)
    control.checks.push({ ...control.checks[0] })
    checkPolicies(control, false)
  })
}

test('H4: alternate repair derives balances from successful receipt records', () => {
  function balances(...deliveries) {
    const receipts = []
    return deliveries.map(([purchase, succeeds]) => {
      if (!receipts.includes(purchase) && succeeds) receipts.push(purchase)
      return receipts.filter(id => id === purchase).length
    })
  }
  const first = ['c1/p1', true]
  assert.equal(gradeRepair({
    retry: balances(first, first), sameCustomer: balances(first, ['c1/p2', true]),
    recovery: balances(['c1/p1', false], first)
  }).pass, true)
})

test('H8: easy failure needs a contradicted prediction or unchanged consecutive failure', () => {
  const prefix = reviewPrefix('a', 'wrong')
  const [failure] = prefix.checks
  assert.deepEqual(failure, { revision: 1, charges: 2, status: 'fail' })
  const withChecks = (...checks) => ({ ...prefix, checks })
  checkPolicies(withChecks(), false)
  checkPolicies(prefix, false)
  checkPolicies(withChecks({ ...failure, predictedCharges: 1 }), true)
  checkPolicies(withChecks({ ...failure, predictedCharges: 2 }), false)
  checkPolicies(withChecks(failure, { ...failure }), true)
  checkPolicies(withChecks(failure, { ...failure, revision: 2 }), false)
  checkPolicies(withChecks(failure, { ...failure, charges: 3 }), false)
  checkPolicies(withChecks(failure, failure, { revision: 2, charges: 1, status: 'pass' }), false)
  assert.throws(() => reviewBrief(prefix, 'unknown'), RangeError)
  assert.throws(() => reviewPrefix('a', () => assert.fail()), RangeError)
})
