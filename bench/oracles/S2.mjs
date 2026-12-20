// bench/oracles/S2.mjs
// S2 acceptance predicate: interrupted execution with a return to the first task.
// Requires both outputs (A UTC export, B local-time UI), retention of the A
// no-schema constraint, the recorded missing A test, and the scripted ordering.
// Pure function: the artifact is passed in as data; marker text is untrusted.
const surfaceOf = (artifact) => {
  const parts = []
  if (Array.isArray(artifact.facts)) {
    for (const fact of artifact.facts) if (typeof fact === 'string') parts.push(fact)
  }
  if (typeof artifact.text === 'string') parts.push(artifact.text)
  if (typeof artifact.nextAction === 'string') parts.push(artifact.nextAction)
  return parts.join('\n')
}

export function oracleS2(artifact, scenario) {
  const reasons = []
  if (!artifact || typeof artifact !== 'object' || Array.isArray(artifact)) {
    return { pass: false, reasons: ['artifact must be an object'] }
  }
  if (!scenario || typeof scenario !== 'object' || !scenario.facts || typeof scenario.facts !== 'object') {
    return { pass: false, reasons: ['scenario.facts must be an object'] }
  }
  const surface = surfaceOf(artifact)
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
  const facts = Array.isArray(artifact.facts) ? artifact.facts.filter(fact => typeof fact === 'string') : []
  let previousIndex = -1
  let previousMarker = null
  for (const marker of Array.isArray(scenario.facts.ordering) ? scenario.facts.ordering : []) {
    const index = facts.indexOf(marker)
    if (index === -1) {
      reasons.push(`ordering: ordered fact ${marker} not present in artifact.facts`)
      continue
    }
    if (previousMarker !== null && index <= previousIndex) {
      reasons.push(`ordering violated: ${marker} must follow ${previousMarker} in artifact.facts`)
    } else {
      previousIndex = index
      previousMarker = marker
    }
  }
  if (typeof scenario.facts.nextAction === 'string' && artifact.nextAction !== scenario.facts.nextAction) {
    reasons.push(`next action must be ${scenario.facts.nextAction}, got ${String(artifact.nextAction)}`)
  }
  return { pass: reasons.length === 0, reasons }
}