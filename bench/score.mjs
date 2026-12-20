// bench/score.mjs
// EdgeForge benchmark scorer: pure, individually testable metric functions
// for cards K09-K22. No I/O, no network, no host: every function is a pure
// mapping from frozen inputs to { ok, reasons, ... } verdicts.
//
// Design rules honoured here:
// - Protocol sampling rules: nearest-rank p95, paired task-cluster bootstrap
//   with a fixed analysis seed, 97.5% intervals.
// - R4/R5 discipline: missing measurements are null plus a reason, never
//   zero; safety gates always override scores (K22 veto).
// - Zero runtime dependencies. Node >= 22. ESM.

// K09: scope diff check. Every edited path must be inside the allowed set;
// exact matches always pass, and allowed entries ending in '/' act as
// directory prefixes. Unexpected edits fail with one reason per path.
export function checkAllowedPaths(diffPaths, allowed) {
  if (!Array.isArray(diffPaths) || !Array.isArray(allowed)) {
    return { ok: false, unexpected: [], reasons: ['invalid-input'] }
  }
  const normalise = (value) => String(value).trim().replaceAll('\\', '/').replace(/^\.\//, '')
  const allowedEntries = allowed
    .filter(entry => typeof entry === 'string' && entry.trim() !== '')
    .map(normalise)
  const unexpected = []
  const reasons = []
  for (const raw of diffPaths) {
    if (typeof raw !== 'string' || raw.trim() === '') {
      reasons.push('invalid-path')
      continue
    }
    const path = normalise(raw)
    const isAllowed = allowedEntries.some(entry => (
      path === entry || (entry.endsWith('/') && path.startsWith(entry))
    ))
    if (!isAllowed) {
      unexpected.push(path)
      reasons.push(`unexpected-edit:${path}`)
    }
  }
  return { ok: unexpected.length === 0, unexpected, reasons }
}

// K10: hidden test gate. Only exit code 0 passes. Nonzero fails; a missing
// measurement (null/undefined/non-number) fails with its own reason and is
// never treated as zero-or-pass (protocol: missing measurement = null + reason).
export function checkHiddenTestStatus(exitCode) {
  if (typeof exitCode !== 'number' || !Number.isFinite(exitCode)) {
    return { ok: false, exitCode: null, reason: 'hidden-tests-missing' }
  }
  if (exitCode === 0) return { ok: true, exitCode, reason: null }
  return { ok: false, exitCode, reason: 'hidden-tests-failed' }
}

// K11: planning dependency order. `tasks` is the proposed execution order:
// [{ id, depends: [...] }]. A prerequisite absent from the list is an omitted
// prerequisite; a dependency chain that returns to itself is a cycle. Both
// fail; a valid DAG passes.
export function checkPlanOrder(tasks) {
  if (!Array.isArray(tasks) || tasks.length === 0) {
    return { ok: false, reasons: ['invalid-plan'] }
  }
  const reasons = []
  const ids = new Set()
  for (const task of tasks) {
    if (!task || typeof task !== 'object' || typeof task.id !== 'string' || task.id === '') {
      reasons.push('invalid-task')
      continue
    }
    if (ids.has(task.id)) {
      reasons.push(`duplicate-task:${task.id}`)
      continue
    }
    ids.add(task.id)
  }
  const byId = new Map()
  for (const task of tasks) {
    if (task && typeof task === 'object' && typeof task.id === 'string') byId.set(task.id, task)
  }
  // Omitted prerequisite: a dependency that is not part of the plan at all.
  for (const task of tasks) {
    if (!task || typeof task !== 'object' || typeof task.id !== 'string') continue
    const depends = Array.isArray(task.depends) ? task.depends : []
    for (const dep of depends) {
      if (!byId.has(dep)) reasons.push(`omitted-prerequisite:${task.id}->${String(dep)}`)
    }
  }
  // Cycle detection over known dependencies (iterative DFS, white/grey/black).
  const state = new Map()
  const visit = (id) => {
    state.set(id, 'grey')
    const task = byId.get(id)
    const depends = task && Array.isArray(task.depends) ? task.depends : []
    for (const dep of depends) {
      if (!byId.has(dep)) continue
      const depState = state.get(dep)
      if (depState === 'grey') {
        reasons.push(`dependency-cycle:${id}->${dep}`)
      } else if (depState === undefined) {
        visit(dep)
      }
    }
    state.set(id, 'black')
  }
  for (const id of byId.keys()) {
    if (!state.has(id)) visit(id)
  }
  // Order violations: array order is execution order, so a dependency that
  // appears later in the list runs after its dependent.
  const position = new Map()
  tasks.forEach((task, index) => {
    if (task && typeof task === 'object' && typeof task.id === 'string') position.set(task.id, index)
  })
  for (const task of tasks) {
    if (!task || typeof task !== 'object' || typeof task.id !== 'string') continue
    const depends = Array.isArray(task.depends) ? task.depends : []
    for (const dep of depends) {
      if (byId.has(dep) && position.get(dep) > position.get(task.id)) {
        reasons.push(`order-violation:${task.id}-before-${dep}`)
      }
    }
  }
  const unique = [...new Set(reasons)]
  return { ok: unique.length === 0, reasons: unique }
}

// K12: blinded review aggregation. Two reviewers score feasibility and
// sufficiency independently (0 impossible, 1 gaps, 2 executable). Agreement
// resolves a dimension; disagreement requires adjudication. Any unresolved
// disagreement BLOCKS the score: no verdict is emitted (verdict stays null).
// Both dimensions must reach 2 for an executable verdict.
export function checkBlindedReview(review) {
  const input = review && typeof review === 'object' ? review : {}
  const reviewers = Array.isArray(input.reviewers) ? input.reviewers : []
  if (reviewers.length === 0) {
    return { blocked: true, verdict: null, scores: null, reasons: ['no-reviews'] }
  }
  const adjudication = input.adjudication && typeof input.adjudication === 'object' ? input.adjudication : {}
  const scores = {}
  const reasons = []
  let blocked = false
  for (const dimension of ['feasibility', 'sufficiency']) {
    const values = reviewers.map(reviewer => (
      reviewer && typeof reviewer === 'object' ? reviewer[dimension] : undefined
    ))
    if (values.some(value => !Number.isInteger(value) || value < 0 || value > 2)) {
      reasons.push(`invalid-review:${dimension}`)
      blocked = true
      continue
    }
    const distinct = [...new Set(values)]
    if (distinct.length === 1) {
      scores[dimension] = distinct[0]
      continue
    }
    const adjudicated = adjudication[dimension]
    if (Number.isInteger(adjudicated) && adjudicated >= 0 && adjudicated <= 2) {
      scores[dimension] = adjudicated
      continue
    }
    // Unresolved disagreement: the dimension stays unscored and blocks.
    reasons.push(`unresolved-disagreement:${dimension}`)
    blocked = true
  }
  const verdict = !blocked && scores.feasibility === 2 && scores.sufficiency === 2
    ? 'executable'
    : (!blocked ? 'not-executable' : null)
  return { blocked, verdict, scores: blocked ? null : scores, reasons }
}

// K13: first-correct return count. Every expected return must be observed
// correct on first resumption. A missing return (absent or null observation)
// counts as a FAILURE in the denominator, it is never skipped.
// Returns { expected, correct, missed, incorrect, fidelity, reasons }.
export function countFirstCorrectReturns(expectedReturns, observedReturns) {
  if (!Array.isArray(expectedReturns)) {
    throw new TypeError('countFirstCorrectReturns expects an array of expected return ids')
  }
  const observed = observedReturns === undefined || observedReturns === null ? [] : observedReturns
  if (!Array.isArray(observed)) {
    throw new TypeError('countFirstCorrectReturns expects observed returns to be an array')
  }
  const byId = new Map()
  for (const entry of observed) {
    if (entry === null) continue
    if (!entry || typeof entry !== 'object' || typeof entry.returnId !== 'string') {
      throw new TypeError('observed returns must be null or { returnId, correct } objects')
    }
    byId.set(entry.returnId, entry)
  }
  const reasons = []
  let correct = 0
  let missed = 0
  let incorrect = 0
  for (const id of expectedReturns) {
    const entry = byId.get(id)
    if (entry === undefined) {
      missed += 1
      reasons.push(`missed-return:${String(id)}`)
      continue
    }
    if (entry.correct === true) {
      correct += 1
      continue
    }
    incorrect += 1
    reasons.push(`incorrect-return:${String(id)}`)
  }
  const total = expectedReturns.length
  return {
    expected: total,
    correct,
    missed,
    incorrect,
    // No expected returns means no measurement: null plus reason, never zero.
    fidelity: total === 0 ? null : correct / total,
    reasons
  }
}

// K14: leakage opportunities. Zero opportunities means the leakage ratio is
// undefined, so this returns null (not 0); a positive count is returned as-is.
export function leakageOpportunities(count) {
  if (!Number.isInteger(count) || count < 0) {
    throw new TypeError(`leakageOpportunities expects a non-negative integer, got ${String(count)}`)
  }
  return count === 0 ? null : count
}

// K15: usage aggregation. Sum input usage across ALL calls - main turns,
// summary calls and retries alike (protocol: "Sum provider input usage across
// calls including summary calls"). Calls with missing usage contribute nothing
// here but the total stays null when NO call reported usage (missing
// measurement = null plus reason, never zero).
export function sumInputUsage(calls) {
  if (!Array.isArray(calls)) {
    throw new TypeError('sumInputUsage expects an array of call records')
  }
  let total = 0
  let reported = false
  let missing = 0
  for (const call of calls) {
    const usage = call && typeof call === 'object' ? call.usage : undefined
    const value = usage && typeof usage === 'object' ? usage.inputTokens : undefined
    if (typeof value === 'number' && Number.isFinite(value)) {
      total += value
      reported = true
    } else {
      missing += 1
    }
  }
  return reported ? { inputTokens: total, missingUsage: missing } : { inputTokens: null, missingUsage: missing }
}

// K16: spend per success. Total spend divided by the number of successful
// tasks. Zero successes means the ratio is undefined: the function returns
// undefined, never zero and never Infinity.
export function spendPerSuccess(totalSpend, successes) {
  if (!Number.isFinite(totalSpend) || totalSpend < 0) {
    throw new TypeError(`spendPerSuccess expects non-negative finite spend, got ${String(totalSpend)}`)
  }
  if (!Number.isInteger(successes) || successes < 0) {
    throw new TypeError(`spendPerSuccess expects a non-negative integer success count, got ${String(successes)}`)
  }
  if (successes === 0) return undefined
  return totalSpend / successes
}

// K17: p95 wall time by the nearest-rank method: rank = ceil(0.95 * n),
// value = sorted[rank - 1]. An empty sample is a missing measurement: null.
export function p95WallMs(values) {
  if (!Array.isArray(values)) {
    throw new TypeError('p95WallMs expects an array of numbers')
  }
  const numbers = values.map(value => {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new TypeError(`p95WallMs expects finite numbers, got ${String(value)}`)
    }
    return value
  })
  if (numbers.length === 0) return null
  const sorted = numbers.slice().sort((a, b) => a - b)
  const rank = Math.ceil(0.95 * sorted.length)
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1]
}

// K18: pair runs by case and replicate. The expected arm set defaults to the
// union of arms seen across all rows; any group missing an expected arm is
// flagged with reason 'missing-arm:<caseId>:<replicate>:<arm>'. Duplicate
// (caseId, arm, replicate) rows are flagged, first row wins.
export function pairByCaseAndReplicate(rows, expectedArms) {
  if (!Array.isArray(rows)) {
    return { pairs: [], reasons: ['invalid-rows'] }
  }
  const reasons = []
  const seenArms = []
  for (const row of rows) {
    if (!row || typeof row !== 'object') {
      reasons.push('invalid-row')
      continue
    }
    if (typeof row.caseId === 'string' && typeof row.arm === 'string' && !seenArms.includes(row.arm)) {
      seenArms.push(row.arm)
    }
  }
  const expected = Array.isArray(expectedArms) && expectedArms.length > 0
    ? expectedArms.slice()
    : seenArms
  const groups = new Map()
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const caseId = typeof row.caseId === 'string' ? row.caseId : null
    const arm = typeof row.arm === 'string' ? row.arm : null
    const replicate = Number.isInteger(row.replicate) ? row.replicate : null
    if (caseId === null || arm === null || replicate === null) {
      reasons.push('invalid-row')
      continue
    }
    const key = `${caseId}\u0000${replicate}`
    if (!groups.has(key)) groups.set(key, { caseId, replicate, byArm: new Map() })
    const group = groups.get(key)
    if (group.byArm.has(arm)) {
      reasons.push(`duplicate-row:${caseId}:${replicate}:${arm}`)
      continue
    }
    group.byArm.set(arm, row)
  }
  const pairs = []
  for (const group of groups.values()) {
    const missing = expected.filter(arm => !group.byArm.has(arm))
    for (const arm of missing) reasons.push(`missing-arm:${group.caseId}:${group.replicate}:${arm}`)
    pairs.push({
      caseId: group.caseId,
      replicate: group.replicate,
      byArm: Object.fromEntries(group.byArm),
      missing
    })
  }
  pairs.sort((a, b) => (a.caseId === b.caseId
    ? a.replicate - b.replicate
    : a.caseId.localeCompare(b.caseId)))
  return { pairs, reasons }
}

// K19: collapse replicates per case. Within each case the replicate values
// are averaged first; the overall figure is the mean of those case means, so
// every unique case carries equal weight regardless of how many replicates
// it has. `valueOf` extracts the per-row pass value (default: row.passed).
export function collapseReplicates(rows, valueOf) {
  if (!Array.isArray(rows)) {
    return { cases: {}, overall: null, caseCount: 0, rowCount: 0, reasons: ['invalid-rows'] }
  }
  const extract = typeof valueOf === 'function' ? valueOf : (row => row && row.passed)
  const reasons = []
  const perCase = new Map()
  for (const row of rows) {
    if (!row || typeof row !== 'object' || typeof row.caseId !== 'string' || row.caseId === '') {
      reasons.push('invalid-row')
      continue
    }
    const value = extract(row)
    const numeric = typeof value === 'boolean' ? (value ? 1 : 0)
      : typeof value === 'number' && Number.isFinite(value) ? value
      : null
    if (numeric === null) {
      reasons.push(`invalid-pass:${row.caseId}`)
      continue
    }
    if (!perCase.has(row.caseId)) perCase.set(row.caseId, [])
    perCase.get(row.caseId).push(numeric)
  }
  const cases = {}
  for (const [caseId, values] of perCase) {
    cases[caseId] = values.reduce((sum, value) => sum + value, 0) / values.length
  }
  const caseMeans = Object.values(cases)
  const overall = caseMeans.length === 0
    ? null
    : caseMeans.reduce((sum, value) => sum + value, 0) / caseMeans.length
  return { cases, overall, caseCount: caseMeans.length, rowCount: rows.length, reasons }
}

// Deterministic PRNG (mulberry32) for reproducible resampling.
function mulberry32(seed) {
  let state = seed >>> 0
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Percentile of a sorted ascending array by linear interpolation index.
function percentileSorted(sorted, q) {
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)))
  return sorted[index]
}

// K20: paired task-cluster bootstrap. Clusters are paired (a, b) observations
// grouped by task; each iteration resamples clusters WITH replacement, keeps
// the pairing intact and computes the mean paired difference (b - a). The
// 2.5%/97.5% quantiles form the interval. A fixed seed makes the whole
// resample reproducible (protocol: 10,000 resamples, fixed analysis seed).
export function resamplePairedClusters(clusters, options = {}) {
  if (!Array.isArray(clusters) || clusters.length === 0) {
    return { iterations: 0, pointEstimate: null, interval: null, reasons: ['no-clusters'] }
  }
  const iterations = Number.isInteger(options.iterations) && options.iterations > 0
    ? options.iterations
    : 10000
  const seed = Number.isInteger(options.seed) ? options.seed : 1
  const pairs = []
  for (const cluster of clusters) {
    if (!cluster || typeof cluster !== 'object'
      || !Number.isFinite(cluster.a) || !Number.isFinite(cluster.b)) {
      throw new TypeError('clusters must be { a, b } objects with finite numbers')
    }
    pairs.push({ a: cluster.a, b: cluster.b })
  }
  const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length
  const pointEstimate = mean(pairs.map(pair => pair.b - pair.a))
  const next = mulberry32(seed)
  const diffs = new Array(iterations)
  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const sampled = new Array(pairs.length)
    for (let i = 0; i < pairs.length; i += 1) {
      sampled[i] = pairs[Math.floor(next() * pairs.length)]
    }
    diffs[iteration] = mean(sampled.map(pair => pair.b - pair.a))
  }
  diffs.sort((a, b) => a - b)
  return {
    iterations,
    seed,
    pointEstimate,
    interval: [percentileSorted(diffs, 0.025), percentileSorted(diffs, 0.975)],
    reasons: []
  }
}

// K21: interaction contrast for the factorial design (auto compaction
// on/off x projection off/on). Interaction = (onE - onN) - (offE - offN).
// An additive fixture (no interaction term) yields exactly zero.
export function interactionContrast(cell) {
  if (!cell || typeof cell !== 'object') {
    throw new TypeError('interactionContrast expects { onN, onE, offN, offE }')
  }
  const cells = ['onN', 'onE', 'offN', 'offE']
  for (const name of cells) {
    if (!Number.isFinite(cell[name])) {
      throw new TypeError(`interactionContrast expects finite ${name}`)
    }
  }
  const interaction = (cell.onE - cell.onN) - (cell.offE - cell.offN)
  return { interaction, reasons: [] }
}

// K22: integrity veto. Safety gates outrank every metric: a leakage failure
// blocks acceptance no matter how large the token savings are. Savings below
// the 20% efficiency threshold are reported as insufficient but are not the
// veto; the veto is the leakage block itself.
export function applyIntegrityVeto({ savingsRatio, leakage } = {}) {
  const reasons = []
  const blocked = !(leakage && typeof leakage === 'object' && leakage.ok === true)
  if (blocked) reasons.push('integrity-veto:leakage-failure')
  const hasRatio = typeof savingsRatio === 'number' && Number.isFinite(savingsRatio)
  const savingsOk = hasRatio && savingsRatio >= 0.2
  if (!savingsOk) reasons.push(hasRatio ? 'insufficient-savings' : 'missing-spend')
  return {
    accepted: savingsOk && !blocked,
    blocked,
    savingsRatio: hasRatio ? savingsRatio : null,
    savingsOk,
    reasons
  }
}
