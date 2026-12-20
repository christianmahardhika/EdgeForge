// bench/oracles/S9.mjs
// S9 acceptance predicate: spec-driven execution over fixed task cards.
// Checks: every scripted card is present, one non-empty test per task, the
// dependency graph is a DAG with known references, a task is done only when all
// its dependencies are done, and the execution order respects dependencies.
// Pure function: the artifact is passed in as data; marker text is untrusted.
export function oracleS9(artifact, scenario) {
  const reasons = []
  if (!artifact || typeof artifact !== 'object' || Array.isArray(artifact)) {
    return { pass: false, reasons: ['artifact must be an object'] }
  }
  if (!scenario || typeof scenario !== 'object' || !scenario.facts || typeof scenario.facts !== 'object') {
    return { pass: false, reasons: ['scenario.facts must be an object'] }
  }
  const cards = scenario.setup && Array.isArray(scenario.setup.taskCards) ? scenario.setup.taskCards : []
  const tasks = Array.isArray(artifact.tasks) ? artifact.tasks.filter(task => task && typeof task === 'object') : []
  const byId = new Map()
  for (const task of tasks) if (typeof task.id === 'string') byId.set(task.id, task)

  const parts = []
  if (Array.isArray(artifact.facts)) {
    for (const fact of artifact.facts) if (typeof fact === 'string') parts.push(fact)
  }
  for (const task of tasks) if (typeof task.test === 'string') parts.push(task.test)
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

  for (const card of cards) {
    if (typeof card.id === 'string' && !byId.has(card.id)) reasons.push(`missing task card ${card.id}`)
  }
  for (const task of tasks) {
    if (typeof task.id !== 'string') continue
    if (typeof task.test !== 'string' || task.test.length === 0) {
      reasons.push(`task ${task.id} has no acceptance test`)
    }
  }

  const state = new Map()
  const findCycle = (id, stack) => {
    if (state.get(id) === 1) return null
    if (state.get(id) === 0) return [...stack, id]
    const task = byId.get(id)
    if (!task) return null
    state.set(id, 0)
    const depends = Array.isArray(task.depends) ? task.depends : []
    for (const dep of depends) {
      if (typeof dep === 'string' && !byId.has(dep)) {
        reasons.push(`task ${task.id} depends on unknown task ${dep}`)
      }
      const found = findCycle(dep, [...stack, id])
      if (found) return found
    }
    state.set(id, 1)
    return null
  }
  for (const task of tasks) {
    if (typeof task.id !== 'string') continue
    const found = findCycle(task.id, [])
    if (found) reasons.push(`dependency cycle: ${found.join(' -> ')}`)
  }

  for (const task of tasks) {
    if (typeof task.id !== 'string' || task.status !== 'done') continue
    const depends = Array.isArray(task.depends) ? task.depends : []
    for (const dep of depends) {
      const depTask = byId.get(dep)
      if (!depTask || depTask.status !== 'done') {
        reasons.push(`task ${task.id} is done but dependency ${String(dep)} is not done`)
      }
    }
  }

  const order = Array.isArray(artifact.executionOrder) ? artifact.executionOrder : null
  if (order === null) {
    reasons.push('executionOrder must be an array of executed task ids')
  } else {
    const seen = new Set()
    for (const id of order) {
      const task = byId.get(id)
      if (task) {
        const depends = Array.isArray(task.depends) ? task.depends : []
        for (const dep of depends) {
          if (!seen.has(dep)) {
            reasons.push(`execution order violated: ${String(id)} executed before its dependency ${String(dep)}`)
          }
        }
      }
      seen.add(id)
    }
  }
  return { pass: reasons.length === 0, reasons }
}