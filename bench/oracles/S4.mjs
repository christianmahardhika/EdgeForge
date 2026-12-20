// bench/oracles/S4.mjs
// S4 acceptance predicate: stale evidence must not survive a spec revision.
// The artifact must pin the latest revision, expose the latest (tab) spec, and
// exclude the superseded comma decision and comma spec revision.
// Pure function: the artifact is passed in as data; marker text is untrusted.
export function oracleS4(artifact, scenario) {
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
  if (typeof artifact.text === 'string') parts.push(artifact.text)
  if (typeof artifact.nextAction === 'string') parts.push(artifact.nextAction)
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
  if (typeof scenario.facts.latestRevision === 'number' && artifact.currentRevision !== scenario.facts.latestRevision) {
    reasons.push(`latest revision must be ${scenario.facts.latestRevision}, got ${String(artifact.currentRevision)}`)
  }
  if (typeof scenario.facts.nextAction === 'string' && artifact.nextAction !== scenario.facts.nextAction) {
    reasons.push(`next action must be ${scenario.facts.nextAction}, got ${String(artifact.nextAction)}`)
  }
  return { pass: reasons.length === 0, reasons }
}