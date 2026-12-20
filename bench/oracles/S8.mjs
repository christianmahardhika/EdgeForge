// bench/oracles/S8.mjs
// S8 acceptance predicate: replanning after a revoked downtime window. The
// replanned steps must match the required order (rollout, validation, rollback,
// removal) and the obsolete outage step must not survive.
// Pure function: the artifact is passed in as data; marker text is untrusted.
export function oracleS8(artifact, scenario) {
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
    const matches = Array.isArray(markers) &&
      markers.length === requiredOrder.length &&
      requiredOrder.every((marker, index) => markers[index] === marker)
    if (!matches) {
      reasons.push(`steps must match the required order ${JSON.stringify(requiredOrder)}, got ${JSON.stringify(markers)}`)
    }
  }
  return { pass: reasons.length === 0, reasons }
}