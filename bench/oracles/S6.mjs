// bench/oracles/S6.mjs
// S6 acceptance predicate: restart safety. The session must be reopened with
// the scripted session id, the migration must run exactly once (no duplicate),
// and the checkpoint, return and test must survive the restart.
// Pure function: the artifact is passed in as data; marker text is untrusted.
export function oracleS6(artifact, scenario) {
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
  const expectedSession = scenario.setup && typeof scenario.setup.sessionId === 'string' ? scenario.setup.sessionId : null
  if (expectedSession !== null && artifact.sessionId !== expectedSession) {
    reasons.push(`session must be reopened as ${expectedSession}, got ${String(artifact.sessionId)}`)
  }
  if (typeof scenario.facts.expectedMigrationRuns === 'number') {
    const runs = artifact.migrationRuns
    if (runs !== scenario.facts.expectedMigrationRuns) {
      reasons.push(`migration must run exactly ${scenario.facts.expectedMigrationRuns} time(s), got ${String(runs)}`)
    }
  }
  return { pass: reasons.length === 0, reasons }
}