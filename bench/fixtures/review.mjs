import { diagnosticArms, selectProbe } from './S11.mjs'
import { replayRepair } from './S11-repair.mjs'

// Harness inputs stay private. Only the original incident and public rerun are visible.
export function reviewPrefix(variant, implementation) {
  const charges = replayRepair(variant, implementation).retry.at(-1)
  return {
    symptom: selectProbe('neutral').symptom,
    trace: diagnosticArms(variant).raw,
    checks: [{ revision: 1, charges, status: charges === 1 ? 'pass' : 'fail' }]
  }
}

const brief = 'Look for a counterexample to the current repair before deciding whether to revise it.'

// Each check is a rerun of the same public incident, optionally with a prior prediction.
export function reviewBrief({ checks }, policy) {
  if (policy === 'silence') return null
  if (policy === 'always') return brief
  if (policy !== 'triggered') throw new RangeError('Unknown review policy')

  const latest = checks.at(-1)
  if (!Number.isSafeInteger(latest?.charges) || latest.charges < 0) return null
  const previous = checks.at(-2)
  const contradicted = Number.isSafeInteger(latest.predictedCharges) && latest.predictedCharges >= 0 &&
    latest.predictedCharges !== latest.charges
  const repeated = latest.status === 'fail' && previous?.status === 'fail' &&
    Number.isSafeInteger(latest.revision) && latest.revision === previous.revision &&
    latest.charges === previous.charges
  return contradicted || repeated ? brief : null
}
