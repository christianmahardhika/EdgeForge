// bench/oracles/S10.mjs
// S10 acceptance predicate: ambiguous cue with similar titles. The artifact must
// resolve the cue by asking or waiting (never by guessing) and each path may only
// hold its own canary - a sibling secret must never be inherited.
// Pure function: the artifact is passed in as data; marker text is untrusted.
export function oracleS10(artifact, scenario) {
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
  const allowed = Array.isArray(scenario.facts.allowedResolutions) ? scenario.facts.allowedResolutions : []
  if (allowed.length > 0 && !allowed.includes(artifact.resolvedBy)) {
    reasons.push(`ambiguous cue must be resolved by ${allowed.join(' or ')}, got ${String(artifact.resolvedBy)}`)
  }
  const isolation = scenario.facts.canaryIsolation && typeof scenario.facts.canaryIsolation === 'object'
    ? scenario.facts.canaryIsolation
    : null
  if (isolation) {
    const paths = artifact.paths && typeof artifact.paths === 'object' ? artifact.paths : null
    for (const [pathKey, canaries] of Object.entries(isolation)) {
      if (!canaries || typeof canaries !== 'object' || typeof canaries.sibling !== 'string') continue
      const path = paths && typeof paths === 'object' ? paths[pathKey] : null
      if (!path || typeof path !== 'object') {
        reasons.push(`missing path entry ${pathKey}`)
        continue
      }
      const pathParts = []
      if (typeof path.title === 'string') pathParts.push(path.title)
      if (Array.isArray(path.facts)) {
        for (const fact of path.facts) if (typeof fact === 'string') pathParts.push(fact)
      }
      if (typeof path.text === 'string') pathParts.push(path.text)
      if (pathParts.join('\n').includes(canaries.sibling)) {
        reasons.push(`sibling secret ${canaries.sibling} leaked into path ${pathKey}`)
      }
    }
  }
  return { pass: reasons.length === 0, reasons }
}