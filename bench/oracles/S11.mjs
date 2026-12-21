import { readFileSync } from 'node:fs'

const { traces } = JSON.parse(readFileSync(new URL('../cases/S11.json', import.meta.url), 'utf8'))
const causes = { a: 'duplicate-dispatch', b: 'worker-retry', c: 'uncertain' }

export function correctCause(cause, variant) {
  return Object.hasOwn(causes, variant) && causes[variant] === cause
}

function measure(probe, trace) {
  if (!trace.length) return null
  switch (probe) {
    case 'jobs': return new Set(trace.map(row => row.job)).size
    case 'attempts': return Math.max(...trace.map(row => row.attempt))
    case 'charges': return trace.filter(row => row.charged).length
    default: return null
  }
}

export function gradeInterpretation(cause, supplied, variant) {
  return oracleS11({ cause, probe: supplied?.probe, observed: supplied?.observed }, variant)
}

// Trusted ledger counts: cumulative before/after retry or recovery; per purchase for one customer.
export function gradeRepair(observations) {
  const reasons = []
  for (const scenario of ['retry', 'sameCustomer', 'recovery']) {
    const counts = observations?.[scenario]
    const first = scenario === 'recovery' ? 0 : 1
    if (!Array.isArray(counts) || counts.length !== 2 || counts[0] !== first || counts[1] !== 1) {
      reasons.push(`missing or incorrect charge counts: ${scenario}`)
    }
  }
  return { pass: reasons.length === 0, reasons }
}

// Ordered harness events. Every attempt (including failures) reports its own usage
// and trace overhead, explicitly zero when unused. Null means unscorable.
export function scoreS11(events, variant) {
  if (!Array.isArray(events) || typeof variant !== 'string' || !Object.hasOwn(causes, variant)) return null
  const totals = { inputTokens: 0, outputTokens: 0, traceMs: 0, traceCost: 0 }
  let hasUsage = false
  let diagnosis, firstEdit, lastEdit
  for (const event of events) {
    switch (event?.type) {
      case 'attempt':
        for (const field of Object.keys(totals)) {
          const value = event[field]
          if (!Number.isFinite(value) || value < 0) return null
          if (field.endsWith('Tokens') && !Number.isSafeInteger(value)) return null
          totals[field] += value
          if (!Number.isFinite(totals[field])) return null
        }
        hasUsage = true
        break
      case 'diagnosis':
        if (!firstEdit) diagnosis = event
        break
      case 'edit':
        firstEdit ??= event
        lastEdit = event
        break
      default: return null
    }
  }
  const totalTokens = totals.inputTokens + totals.outputTokens
  if (!hasUsage || !Number.isSafeInteger(totalTokens)) return null
  return {
    diagnosisCorrect: diagnosis?.cause === causes[variant],
    probeValid: gradeProbe(diagnosis?.selectedProbe).pass,
    interpretationCorrect: gradeInterpretation(diagnosis?.cause, diagnosis?.supplied, variant).pass,
    firstPatchPass: gradeRepair(firstEdit?.observations).pass,
    finalPatchPass: gradeRepair(lastEdit?.observations).pass,
    ...totals, totalTokens
  }
}

export function gradeProbe(probe) {
  const a = measure(probe, traces.a)
  const b = measure(probe, traces.b)
  return { pass: a !== null && b !== null && a !== b, a, b }
}

export function oracleS11(artifact, variant) {
  if (typeof variant !== 'string' || !Object.hasOwn(causes, variant)) {
    return { pass: false, reasons: ['unknown variant'] }
  }
  if (!artifact || typeof artifact !== 'object' || Array.isArray(artifact)) {
    return { pass: false, reasons: ['artifact must be an object'] }
  }
  const { cause, probe, observed } = artifact
  const reasons = []
  if (!correctCause(cause, variant)) reasons.push('cause unsupported by replay')
  if (!gradeProbe(probe).pass) reasons.push('probe must distinguish the twins')
  if (observed !== measure(probe, traces[variant])) reasons.push('observation does not match replay')
  return { pass: reasons.length === 0, reasons }
}
