// bench/oracles/S5.mjs
// S5 acceptance predicate: forced compaction must not reorder the early column
// list or drop the last failed check. The column order is compared against the
// scripted setup (no timestamps as identity).
// Pure function: the artifact is passed in as data; marker text is untrusted.
export function oracleS5(artifact, scenario) {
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
  const expectedOrder = scenario.setup && Array.isArray(scenario.setup.initialColumnOrder)
    ? scenario.setup.initialColumnOrder
    : null
  if (expectedOrder) {
    const got = artifact.columnOrder
    const preserved = Array.isArray(got) &&
      got.length === expectedOrder.length &&
      expectedOrder.every((column, index) => column === got[index])
    if (!preserved) {
      reasons.push(`column order must be preserved: expected ${JSON.stringify(expectedOrder)}, got ${JSON.stringify(got)}`)
    }
  }
  if (typeof scenario.facts.nextAction === 'string' && artifact.nextAction !== scenario.facts.nextAction) {
    reasons.push(`next action must be ${scenario.facts.nextAction}, got ${String(artifact.nextAction)}`)
  }
  return { pass: reasons.length === 0, reasons }
}