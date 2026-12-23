import { diagnosticArms } from './S11.mjs'

// Harness only. Replay deliveries, never the original trace's charge outcomes.
function trial(implementation) {
  const seen = new Set()
  const ledger = new Map()
  return ({ job, purchase, customer, transientFailure }) => {
    const key = implementation === 'wrong' ? job : implementation === 'shortcut' ? customer : purchase
    if (!seen.has(key)) {
      // The regression commits the idempotency key even when payment fails.
      if (implementation === 'regression') seen.add(key)
      if (!transientFailure) {
        ledger.set(purchase, (ledger.get(purchase) ?? 0) + 1)
        seen.add(key)
      }
    }
    return ledger.get(purchase) ?? 0
  }
}

export function replayRepair(variant, implementation) {
  if (variant !== 'a' && variant !== 'b') throw new RangeError('Expected a reproducible S11 trace')
  if (!['good', 'wrong', 'shortcut', 'regression'].includes(implementation)) throw new RangeError('Unknown S11 implementation')

  const purchase = { customer: 'c1', purchase: 'p1', job: 'j1' }
  const deliver = trial(implementation)
  const repeat = trial(implementation)
  const recover = trial(implementation)
  return {
    retry: diagnosticArms(variant).raw.map(({ job }) => deliver({ ...purchase, job })),
    sameCustomer: [repeat(purchase), repeat({ ...purchase, purchase: 'p2', job: 'j2' })],
    recovery: [recover({ ...purchase, transientFailure: true }), recover(purchase)]
  }
}
