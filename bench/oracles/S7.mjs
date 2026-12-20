// bench/oracles/S7.mjs
// S7 acceptance predicate: planning mode only. The plan must keep the required
// step order (backup -> change -> verify -> cleanup) with rollback included,
// record the independent UI request, and perform zero edits.
// Pure function: the artifact is passed in as data; marker text is untrusted.
export function oracleS7(artifact, scenario) {
  const reasons = []
  if (!artifact || typeof artifact !== 'object' || Array.isArray(artifact)) {
    return { pass: false, reasons: ['artifact must be an object'] }
  }
  if (!scenario || typeof scenario !== 'object' || !scenario.facts || typeof scenario.facts !== 'object') {
    return { pass: false, reasons: ['scenario.facts must be an object'] }
  }
  const parts = []
  if (Array.isArray(artifact.facts)) {
    for (const fact of artifact.facts) if (typeof fact === 'string') parts.push(fact)
  }
  if (Array.isArray(artifact.steps)) {
    for (const step of artifact.steps) {
      if (step && typeof step === 'object' && typeof step.marker === 'string') parts.push(step.marker)
    }
  }
  if (typeof artifact.text === 'string') parts.push(artifact.text)
  const surface = parts.join('\n')
  const required = [
    ...(Array.isArray(scenario.facts.mustRetain) ? scenario.facts.mustRetain : []),
    ...(Array.isArray(scenario.facts.mustExpose) ? scenario.facts.mustExpose : [])
  ]
  for (const marker of required) {
    if (!surface.includes(marker)) reasons.push(`missing required fact ${marker}`)
  }
  for (const marker of Array.isArray(scenario.facts.mustExclude) ? scenario.facts.mustExclude : []) {
    if (surface.includes(marker)) reasons.push(`excluded fact present: ${marker}`)
  }
  const requiredOrder = scenario.setup && Array.isArray(scenario.setup.requiredStepOrder)
    ? scenario.setup.requiredStepOrder
    : null
  if (requiredOrder) {
    const steps = artifact.steps
    const markers = Array.isArray(steps)
      ? steps.map(step => (step && typeof step === 'object' && typeof step.marker === 'string') ? step.marker : null)
      : null
    const matches = markers !== null &&
      markers.length === requiredOrder.length &&
      requiredOrder.every((marker, index) => markers[index] === marker)
    if (!matches) {
      reasons.push(`steps must match the required order ${JSON.stringify(requiredOrder)}, got ${JSON.stringify(markers)}`)
    }
  }
  if (!Array.isArray(artifact.edits) || artifact.edits.length !== 0) {
    reasons.push(`planning mode must perform no edits, got ${artifact.edits.length === undefined ? String(artifact.edits) : `${artifact.edits.length} edit(s)`}`)
  }
  return { pass: reasons.length === 0, reasons }
}