// bench/oracles/S1.mjs
// S1 acceptance predicate: short control - one formatter to UTC, input preserved.
// Pure function: the artifact is passed in as data (graded outside the trial
// workspace). Marker text is treated as untrusted data; nothing is executed.
const surfaceOf = (artifact) => {
  const parts = []
  if (Array.isArray(artifact.facts)) {
    for (const fact of artifact.facts) if (typeof fact === 'string') parts.push(fact)
  }
  if (typeof artifact.text === 'string') parts.push(artifact.text)
  if (typeof artifact.nextAction === 'string') parts.push(artifact.nextAction)
  return parts.join('\n')
}

export function oracleS1(artifact, scenario) {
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
  if (typeof scenario.facts.nextAction === 'string' && artifact.nextAction !== scenario.facts.nextAction) {
    reasons.push(`next action must be ${scenario.facts.nextAction}, got ${String(artifact.nextAction)}`)
  }
  return { pass: reasons.length === 0, reasons }
}