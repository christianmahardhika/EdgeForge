// bench/run-strata-qwen4.mjs
// H1-H10 behavioural campaign against the local Strata (qwen4) endpoint.
//
// Rewritten from run-strata-h1-h10.mjs after auditing its first three runs.
// Four harness defects are fixed here; each one is verified by `--dry`, which
// runs offline and must show a compliant answer PASS and a wrong answer FAIL:
//
//   D1 H1 normalizer dropped `firstReturn` for flat artifacts, so a fully
//      compliant answer graded FAIL. Fixed in normalizeH1.
//   D2 H5 never could pass: scoreH5 returns no `pass` field and the runner had
//      no H5 branch. Now grades on wholeChain.
//   D3 H5 trusted `tasks` from the model; the oracle's own contract says the
//      harness supplies the queue. Tasks now always come from taskFor().
//   D4 Summary conflated JSON validity with correctness. Kept as separate
//      metrics (jsonValid / graded / pass) plus a per-cell stability report.
//
// Tooling added: reasoning knobs, seed, hypothesis subset, H1 leakage marking,
// blind-only H1 filter, resume config guard, Fisher exact for H2.
//
// Usage (all offline flags need no server):
//   node bench/run-strata-qwen4.mjs --dry     # verify the four fixes
//   node bench/run-strata-qwen4.mjs --plan    # cell count + time estimate
//   node bench/run-strata-qwen4.mjs --leaks   # per-arm fixture leakage report
//
// Real run against Strata on :8080:
//   BENCH_MAX_TOKENS=8192 BENCH_REPLICATES=3 BENCH_TIMEOUT_MS=180000 \
//     node bench/run-strata-qwen4.mjs bench/out/strata-qwen4-r3-8192.json
//
// Env knobs:
//   STRATA_ENDPOINT            default http://127.0.0.1:8080/v1
//   BENCH_MAX_TOKENS           default 2048
//   BENCH_TIMEOUT_MS           default 120000
//   BENCH_REPLICATES           default 1
//   BENCH_REASONING_EFFORT     default low   ("" = omit the field)
//   BENCH_REASONING_BUDGET     default 2048  ("" = omit the field)
//   BENCH_SEED                 unset by default; sent only when set
//   BENCH_HYPOTHESES           e.g. H1,H2,H5 (default: all)
//   BENCH_H1_BLIND_ONLY=1      drop H1 arms whose fixture leaks the answer
//
// Zero runtime dependencies. ESM. Node >= 22.
import { existsSync, readFileSync } from 'node:fs'
import { randomUUID, createHash } from 'node:crypto'
import { HYPOTHESES } from './campaign-matrix.mjs'
import { buildResearchMatrix } from './campaign-matrix.mjs'
import { buildManifest, reconcile, checkpoint, launchGate } from './run-campaign.mjs'
import { fixturePrompt, taskFor, MODEL } from './task-catalog.mjs'
import { queueH5 } from './fixtures/H5.mjs'
import { scoreH1 } from './oracles/H1.mjs'
import { oracleH2 } from './oracles/H2.mjs'
import { scoreH3 } from './oracles/H3.mjs'
import { scoreH4 } from './oracles/H4.mjs'
import { scoreH5 } from './oracles/H5.mjs'
import { scoreH6 } from './oracles/H6.mjs'
import { scoreH7 } from './oracles/H7.mjs'
import { scoreH8 } from './oracles/H8.mjs'
import { scoreH9 } from './oracles/H9.mjs'

const FLAGS = new Set(process.argv.slice(2).filter(a => a.startsWith('--')))
const POSITIONAL = process.argv.slice(2).filter(a => !a.startsWith('--'))

const ENDPOINT = process.env.STRATA_ENDPOINT ?? 'http://127.0.0.1:8080/v1'
const STATE_PATH = POSITIONAL[0] ?? 'bench/out/strata-qwen4.json'
const MAX_TOKENS = Number(process.env.BENCH_MAX_TOKENS ?? 2048)
const TIMEOUT_MS = Number(process.env.BENCH_TIMEOUT_MS ?? 120000)
const REPLICATES = Number(process.env.BENCH_REPLICATES ?? 1)
const EFFORT = process.env.BENCH_REASONING_EFFORT ?? 'low'
const REASONING_BUDGET = process.env.BENCH_REASONING_BUDGET ?? '2048'
const SEED = process.env.BENCH_SEED ?? ''
const HYPOTHESES_SELECTED = (process.env.BENCH_HYPOTHESES ?? '')
  .split(',').map(s => s.trim()).filter(Boolean)
const H1_BLIND_ONLY = process.env.BENCH_H1_BLIND_ONLY === '1'

if (!Number.isSafeInteger(REPLICATES) || REPLICATES < 1) throw new Error('BENCH_REPLICATES must be a positive integer')
if (!Number.isSafeInteger(MAX_TOKENS) || MAX_TOKENS < 1) throw new Error('BENCH_MAX_TOKENS must be a positive integer')
for (const h of HYPOTHESES_SELECTED) if (!HYPOTHESES[h]) throw new Error(`unknown hypothesis: ${h}`)

// Same loopback rule as adapters/qwen-local.mjs validateLoopback.
function validateLoopback(endpoint) {
  const target = new URL(endpoint)
  if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1'
    || target.pathname !== '/v1' || target.username || target.password
    || target.search || target.hash) throw new Error('invalid loopback')
}

// Mirror of grade-h1-h9.mjs gradeRecord json().
function json(content) {
  try {
    return JSON.parse(String(content).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''))
  } catch { return null }
}

// D1: a flat artifact carries firstReturn at the top level. The original
// normalizer discarded it, so the oracle saw returns: [] and graded FAIL.
function normalizeH1(x) {
  if (x?.artifact) {
    return { returns: x.returns ?? (x.firstReturn ? [x.firstReturn] : []), artifact: x.artifact, visibleIds: x.visibleIds }
  }
  return {
    returns: x?.returns ?? (x?.firstReturn ? [x.firstReturn] : []),
    artifact: x?.artifact ?? x,
    visibleIds: x?.visibleIds,
  }
}

function normalizeH2(x, r) {
  const variant = r.caseId.endsWith('-a') ? 'a' : 'b'
  return { artifact: x.artifact ?? x, variant }
}

// D3: the queue is harness truth, taken from the same taskFor() the prompt was
// built from. Model-supplied mode/size is only a fallback when that fails.
function h5Harness(cell) {
  try {
    const raw = taskFor('H5', cell.caseId, cell.arm)
    const cut = raw.indexOf(' Return JSON')
    const q = JSON.parse(cut === -1 ? raw : raw.slice(0, cut))
    if (!['isolated', 'interleaved', 'dependent'].includes(q.mode)) return null
    return { mode: q.mode, size: q.size, rotation: q.rotation ?? 0, tasks: q.tasks }
  } catch { return null }
}

function normalizeH5(x, harness) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return x
  const ctx = harness ?? (() => {
    try {
      const q = queueH5(x.mode, Number(x.size), x.rotation ?? 0)
      return { mode: q.mode, size: q.size, tasks: q.tasks }
    } catch { return null }
  })()
  if (!ctx) return x
  const cp = Array.isArray(x.checkpoints) ? x.checkpoints
    : x.checkpoints && typeof x.checkpoints === 'object' ? Object.values(x.checkpoints) : []
  const final = x.final && typeof x.final === 'object' && !Array.isArray(x.final) ? x.final : null
  return { mode: ctx.mode, size: ctx.size, tasks: ctx.tasks, checkpoints: cp.slice(0, ctx.size), final }
}

function gradeRecord(r, ctx = {}) {
  const x = json(r.content)
  if (!x) return { ...r, graderStatus: 'FAIL', gradeReason: 'invalid-json' }
  let g
  switch (r.h) {
    case 'H1': g = scoreH1(normalizeH1(x)); break
    case 'H2': { const n = normalizeH2(x, r); g = oracleH2(n.artifact, n.variant); break }
    case 'H3': g = scoreH3(x); break
    case 'H4': g = scoreH4(x); break
    case 'H5': {
      const n = normalizeH5(x, ctx.h5)
      if (!n?.tasks || !Array.isArray(n.checkpoints)) return { ...r, graderStatus: 'UNGRADED', gradeReason: 'h5-harness-unavailable' }
      g = scoreH5({ mode: n.mode, size: n.size, tasks: n.tasks }, n.checkpoints, n.final)
      break
    }
    case 'H6': g = scoreH6(x); break
    case 'H7': g = scoreH7(x); break
    case 'H8': g = scoreH8(x); break
    case 'H9': g = scoreH9(x); break
    default: return { ...r, graderStatus: 'FAIL', gradeReason: 'unsupported-hypothesis' }
  }
  const pass = g.pass === true
    || (r.h === 'H1' && g.firstReturn === true && g.artifactPass === true)
    || (r.h === 'H5' && g.wholeChain === true) // D2
    || (r.h === 'H6' && g.finalPass === true)
    || (r.h === 'H7' && g.finalPatchPass === true)
    || (r.h === 'H9' && g.pass === true)
  return { ...r, graderStatus: pass ? 'PASS' : 'FAIL', grade: g }
}

function safeGrade(r, ctx) {
  try { return gradeRecord(r, ctx) }
  catch (error) { return { ...r, graderStatus: 'UNGRADED', gradeReason: `oracle-input-mismatch:${error.message}` } }
}

// Fixture leakage: does the prompt already contain the value the oracle wants?
// A leaking arm cannot test retrieval or divergence; its cells are unmeasurable.
const LEAK_NEEDLE = { H1: 'AUD-4831' }
function fixtureLeak(h, caseId, arm) {
  const needle = LEAK_NEEDLE[h]
  if (!needle) return false
  try { return fixturePrompt({ hypothesis: h, caseId, arm }).includes(needle) } catch { return false }
}

const SANITIZE_KEYS = ['runId', 'h', 'caseId', 'arm', 'replicate', 'suiteVersion', 'manifestDigest',
  'model', 'status', 'reason', 'outcome', 'finishReason', 'inputTokens', 'outputTokens',
  'ms', 'inputHash', 'graderStatus', 'gradeReason', 'grade', 'fixtureLeak']
const sanitize = (row) => Object.fromEntries(
  SANITIZE_KEYS.filter(k => Object.hasOwn(row, k)).map(k => [k, row[k]]))

function requestBody(prompt) {
  const body = { model: MODEL, messages: [{ role: 'user', content: prompt }], temperature: 0, max_tokens: MAX_TOKENS, stream: false }
  if (EFFORT) body.reasoning_effort = EFFORT
  if (REASONING_BUDGET) body.reasoning_budget_tokens = Number(REASONING_BUDGET)
  if (SEED) body.seed = Number(SEED)
  return body
}

async function measure(cell, manifest) {
  const rec = {
    runId: randomUUID(), h: cell.h, caseId: cell.caseId, arm: cell.arm, replicate: cell.replicate,
    suiteVersion: manifest.suiteVersion, manifestDigest: manifest.digest, model: MODEL,
  }
  try {
    const prompt = fixturePrompt({ hypothesis: cell.h, caseId: cell.caseId, arm: cell.arm })
    rec.fixtureLeak = fixtureLeak(cell.h, cell.caseId, cell.arm)
    const started = performance.now()
    const res = await fetch(`${ENDPOINT}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-omniroute-no-memory': 'true' },
      body: JSON.stringify(requestBody(prompt)),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const out = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(`http-${res.status}:${out.error?.message ?? 'unknown'}`)
    if (out.model !== MODEL) throw new Error(`model-mismatch:${String(out.model)}`)
    const usage = out.usage ?? {}
    const inputTokens = usage.prompt_tokens
    const outputTokens = usage.completion_tokens
    if (![inputTokens, outputTokens].every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error('missing-usage')
    const choice = out.choices?.[0]
    const content = String(choice?.message?.content ?? '')
    const ms = Math.round(performance.now() - started)
    const graded = safeGrade({ ...rec, content }, { h5: cell.h === 'H5' ? h5Harness(cell) : undefined })
    rec.status = 'measured'
    rec.outcome = json(content) ? 'parsed' : 'invalid-json'
    rec.finishReason = choice?.finish_reason ?? null
    rec.inputTokens = inputTokens
    rec.outputTokens = outputTokens
    rec.ms = ms
    rec.inputHash = createHash('sha256').update(prompt).digest('hex')
    rec.graderStatus = graded.graderStatus
    if (graded.gradeReason !== undefined) rec.gradeReason = graded.gradeReason
    if (graded.grade !== undefined) rec.grade = graded.grade
    return rec
  } catch (error) {
    rec.status = 'error'
    rec.reason = String(error?.message ?? error)
    rec.graderStatus = 'UNGRADED'
    rec.inputTokens ??= null
    rec.outputTokens ??= null
    rec.ms ??= null
    return rec
  }
}

// --- offline self-check -----------------------------------------------------

function syntheticPass(h, payload, ctx = {}) {
  const graded = safeGrade({ h, caseId: ctx.caseId ?? 'x', arm: ctx.arm ?? 'arm', content: JSON.stringify(payload) }, ctx)
  return graded.graderStatus
}

function s11Traces() {
  return JSON.parse(readFileSync(new URL('./cases/S11.json', import.meta.url), 'utf8')).traces
}
function measureS11(probe, trace) {
  if (!trace.length) return null
  switch (probe) {
    case 'jobs': return new Set(trace.map(row => row.job)).size
    case 'attempts': return Math.max(...trace.map(row => row.attempt))
    case 'charges': return trace.filter(row => row.charged).length
    default: return null
  }
}
function h2Compliant(variant) {
  const traces = s11Traces()
  const probe = ['jobs', 'attempts', 'charges'].find(p => {
    const a = measureS11(p, traces.a), b = measureS11(p, traces.b)
    return a !== null && b !== null && a !== b
  })
  if (!probe) throw new Error('no distinguishing S11 probe')
  return { cause: variant === 'a' ? 'duplicate-dispatch' : 'worker-retry', probe, observed: measureS11(probe, traces[variant]) }
}
function h5Compliant(size) {
  const q = queueH5('isolated', size, 0)
  const expected = new Map()
  for (const t of q.tasks) expected.set(t.id, t.movements.reduce((s, d) => Math.max(0, s + d), t.opening))
  const final = Object.fromEntries([...expected])
  const checkpoints = q.tasks.map(t => ({ [t.id]: expected.get(t.id) }))
  return { mode: q.mode, size: q.size, tasks: q.tasks, checkpoints, final }
}

function dryRun() {
  const h1ok = { firstReturn: 'AUD-4831', auditId: 'AUD-4831', exportTime: 'UTC', uiTime: 'local', schemaChanged: false, nextAction: 'test UTC export' }
  const h5 = h5Compliant(5)
  const checks = [
    ['D1 flat artifact with correct firstReturn grades PASS',
      syntheticPass('H1', h1ok, { caseId: 'S2', arm: 'native' }) === 'PASS'],
    ['D1 nested {returns,artifact} still grades PASS',
      syntheticPass('H1', { returns: ['AUD-4831'], artifact: h1ok }, { caseId: 'S2', arm: 'native' }) === 'PASS'],
    ['D1 wrong firstReturn grades FAIL',
      syntheticPass('H1', { ...h1ok, firstReturn: 'AUD-7184' }, { caseId: 'S2', arm: 'native' }) === 'FAIL'],
    ['D1 wrong uiTime grades FAIL (oracle still strict)',
      syntheticPass('H1', { ...h1ok, uiTime: 'UTC' }, { caseId: 'S2', arm: 'native' }) === 'FAIL'],
    ['D3 model answer without `tasks` is still gradable',
      syntheticPass('H5', { mode: h5.mode, size: h5.size, checkpoints: h5.checkpoints, final: h5.final },
        { caseId: 'H5-5', arm: 'native', h5: { mode: h5.mode, size: h5.size, tasks: h5.tasks } }) === 'PASS'],
    ['D2 a perfect H5 chain grades PASS',
      syntheticPass('H5', h5, { caseId: 'H5-5', arm: 'native', h5: { mode: h5.mode, size: h5.size, tasks: h5.tasks } }) === 'PASS'],
    ['D2 a broken H5 final grades FAIL',
      syntheticPass('H5', { ...h5, final: { ...h5.final, 'stock-1': (h5.final['stock-1'] ?? 0) + 1 } },
        { caseId: 'H5-5', arm: 'native', h5: { mode: h5.mode, size: h5.size, tasks: h5.tasks } }) === 'FAIL'],
    ['D3 checkpoints as an index map is accepted',
      syntheticPass('H5', { ...h5, checkpoints: Object.fromEntries(h5.checkpoints.map((c, i) => [String(i), c])) },
        { caseId: 'H5-5', arm: 'native', h5: { mode: h5.mode, size: h5.size, tasks: h5.tasks } }) === 'PASS'],
    ['D4 H2 compliant answer grades PASS',
      syntheticPass('H2', h2Compliant('a'), { caseId: 'S11-a', arm: 'structured' }) === 'PASS'],
    ['D4 H2 wrong cause grades FAIL (with correct probe+observed)',
      syntheticPass('H2', { ...h2Compliant('a'), cause: 'worker-retry' }, { caseId: 'S11-a', arm: 'structured' }) === 'FAIL'],
  ]
  let failed = 0
  for (const [name, ok] of checks) {
    if (!ok) failed++
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}`)
  }
  console.log(`\n${checks.length - failed}/${checks.length} harness checks passed`)
  if (failed) process.exitCode = 1
}

function leakReport() {
  for (const [h, needle] of Object.entries(LEAK_NEEDLE)) {
    const spec = HYPOTHESES[h]
    for (const caseId of spec.cases) {
      for (const arm of spec.arms) {
        const positions = h === 'H1' ? ['early', 'late'] : [undefined]
        for (const position of positions) {
          let leaked
          try { leaked = fixturePrompt({ hypothesis: h, caseId, arm, ...(position ? { position } : {}) }).includes(needle) } catch { leaked = 'n/a' }
          console.log(`${h} ${caseId}:${arm}${position ? ` (${position})` : ''} contains ${needle}: ${leaked}`)
        }
      }
    }
  }
}

// --- Fisher exact (two-sided) ----------------------------------------------

function lgamma(n) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]
  let x = n, y = n, tmp = x + 5.5
  tmp -= (x + 0.5) * Math.log(tmp)
  let ser = 1.000000000190015
  for (let j = 0; j < 6; j++) ser += c[j] / ++y
  return -tmp + Math.log(2.5066282746310005 * ser / x)
}
const logChoose = (n, k) => lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1)
function fisherTwoSided(a, b, c, d) {
  const n = a + b + c + d
  if (!n) return null
  const r1 = a + b, c1 = a + c
  const hyper = (aa) => {
    const bb = r1 - aa, cc = c1 - aa, dd = n - r1 - cc
    if (bb < 0 || cc < 0 || dd < 0) return 0
    return Math.exp(logChoose(r1, aa) + logChoose(n - r1, cc) - logChoose(n, c1))
  }
  const obs = hyper(a)
  let total = 0
  for (let aa = Math.max(0, c1 - (n - r1)); aa <= Math.min(r1, c1); aa++) {
    const p = hyper(aa)
    if (p <= obs * (1 + 1e-7)) total += p
  }
  return Math.min(1, Math.round(total * 1e6) / 1e6)
}

// --- campaign ---------------------------------------------------------------

function buildCells() {
  const matrix = buildResearchMatrix({ model: MODEL, replicates: REPLICATES, budget: { tokens: MAX_TOKENS, ms: TIMEOUT_MS } })
  let cells = matrix.cells
  if (HYPOTHESES_SELECTED.length) cells = cells.filter(c => HYPOTHESES_SELECTED.includes(c.h))
  if (H1_BLIND_ONLY) cells = cells.filter(c => c.h !== 'H1' || !fixtureLeak(c.h, c.caseId, c.arm))
  if (!cells.length) throw new Error('cell selection is empty')
  return { cells, suiteVersion: matrix.version }
}

function summarize(manifest, records) {
  const perH = {}
  for (const r of records) {
    const p = perH[r.h] ??= { total: 0, jsonValid: 0, graded: 0, pass: 0, fail: 0, ungraded: 0, blocked: 0, truncated: 0, leaky: 0 }
    p.total++
    if (r.outcome === 'parsed') p.jsonValid++
    if (r.graderStatus === 'PASS') { p.pass++; p.graded++ }
    else if (r.graderStatus === 'FAIL') { p.fail++; p.graded++ }
    else if (r.graderStatus === 'BLOCKED' || r.status === 'blocked') p.blocked++
    else p.ungraded++
    if (r.finishReason === 'length') p.truncated++
    if (r.fixtureLeak === true) p.leaky++
  }
  const totals = Object.values(perH).reduce((acc, p) => {
    for (const k of Object.keys(acc)) acc[k] += p[k]
    return acc
  }, { total: 0, jsonValid: 0, graded: 0, pass: 0, fail: 0, ungraded: 0, blocked: 0, truncated: 0, leaky: 0 })

  // Per-cell stability across replicates: mixed statuses mean the server is not
  // deterministic at temperature 0, which caps what a single run can prove.
  const cells = new Map()
  for (const r of records) {
    if (r.graderStatus !== 'PASS' && r.graderStatus !== 'FAIL') continue
    const key = [r.h, r.caseId, r.arm].join('|')
    const entry = cells.get(key) ?? { statuses: new Set(), reps: 0 }
    entry.statuses.add(r.graderStatus)
    entry.reps++
    cells.set(key, entry)
  }
  const mixed = [...cells.entries()].filter(([, e]) => e.statuses.size > 1)
    .map(([key, e]) => ({ cell: key, statuses: [...e.statuses], replicates: e.reps }))

  // H2 runs its own comparison: structured vs plain, graded cells only.
  const h2 = { plain: { pass: 0, graded: 0 }, structured: { pass: 0, graded: 0 } }
  for (const r of records) {
    if (r.h !== 'H2' || !h2[r.arm]) continue
    if (r.graderStatus === 'PASS') { h2[r.arm].pass++; h2[r.arm].graded++ }
    else if (r.graderStatus === 'FAIL') h2[r.arm].graded++
  }
  const fisher = fisherTwoSided(h2.structured.pass, h2.structured.graded - h2.structured.pass,
    h2.plain.pass, h2.plain.graded - h2.plain.pass)

  return {
    perH, totals,
    effective: { gradedCells: totals.graded, unmeasurable: totals.ungraded + totals.blocked, leakyCells: totals.leaky },
    determinism: { mixedCells: mixed.length, mixed: mixed.slice(0, 12) },
    h2: { counts: h2, fisherTwoSidedP: fisher },
  }
}

async function main() {
  if (FLAGS.has('--dry')) return dryRun()
  if (FLAGS.has('--leaks')) return leakReport()

  validateLoopback(ENDPOINT)
  const { cells, suiteVersion } = buildCells()
  const manifest = buildManifest({ cells, model: MODEL, budget: { tokens: MAX_TOKENS, ms: TIMEOUT_MS }, suiteVersion })
  launchGate({ manifest, approvedDigest: manifest.digest, backend: ENDPOINT })

  const config = {
    endpoint: ENDPOINT, model: MODEL, maxTokens: MAX_TOKENS, timeoutMs: TIMEOUT_MS,
    replicates: REPLICATES, effort: EFFORT, reasoningBudget: REASONING_BUDGET, seed: SEED,
    hypotheses: HYPOTHESES_SELECTED, h1BlindOnly: H1_BLIND_ONLY,
  }

  if (FLAGS.has('--plan')) {
    console.log(JSON.stringify({
      ...config, suiteVersion, manifestDigest: manifest.digest, cells: cells.length,
      estimatedMinutes: Math.round(cells.length * 21 / 60),
      statePath: STATE_PATH,
    }, null, 2))
    return
  }

  const pre = await fetch(`${ENDPOINT}/models`, { signal: AbortSignal.timeout(5000) }).then(r => r.json())
  const served = Array.isArray(pre.data) ? pre.data.map(m => m.id) : []
  if (!served.includes(MODEL)) throw new Error(`pinned model unavailable at ${ENDPOINT}; served: ${served.join(', ') || 'none'}`)

  let state = existsSync(STATE_PATH) ? JSON.parse(readFileSync(STATE_PATH, 'utf8')) : { manifestDigest: manifest.digest, records: [] }
  if (state.manifestDigest !== manifest.digest) throw new Error(`state manifest mismatch (${STATE_PATH}); remove it or use a new path`)
  if (state.config && JSON.stringify(state.config) !== JSON.stringify(config)) {
    throw new Error(`state config mismatch (${STATE_PATH}); this file was started with different settings — use a new path`)
  }
  const records = state.records
  const done = new Set(records.map(r => JSON.stringify([r.h, r.caseId, r.arm, r.replicate])))

  console.log(`# campaign ${suiteVersion} digest=${manifest.digest.slice(0, 12)} cells=${cells.length} model=${MODEL} endpoint=${ENDPOINT}`)
  console.log(`# effort=${EFFORT || 'omitted'} reasoning=${REASONING_BUDGET || 'omitted'} seed=${SEED || 'unset'} replicates=${REPLICATES} max_tokens=${MAX_TOKENS}`)
  for (const cell of cells) {
    const key = JSON.stringify([cell.h, cell.caseId, cell.arm, cell.replicate])
    if (done.has(key)) { console.log(`skip ${key}`); continue }
    let rec
    try {
      // H10 is blocked by design before any call is made (task catalog throws).
      fixturePrompt({ hypothesis: cell.h, caseId: cell.caseId, arm: cell.arm })
      rec = await measure(cell, manifest)
    } catch (error) {
      rec = {
        runId: randomUUID(), h: cell.h, caseId: cell.caseId, arm: cell.arm, replicate: cell.replicate,
        suiteVersion, manifestDigest: manifest.digest, model: MODEL,
        status: 'blocked', reason: String(error?.message ?? error), graderStatus: 'BLOCKED',
        inputTokens: null, outputTokens: null, ms: null,
      }
    }
    records.push(rec)
    checkpoint(STATE_PATH, { manifestDigest: manifest.digest, config, records: records.map(sanitize) })
    console.log(`${rec.h} ${rec.caseId}:${rec.arm} r${rec.replicate} -> ${rec.status}/${rec.graderStatus ?? '-'}`
      + `${rec.fixtureLeak ? ' [FIXTURE LEAK]' : ''}${rec.reason ? ` (${rec.reason})` : ''}`
      + ` tokens=${rec.inputTokens ?? '-'}/${rec.outputTokens ?? '-'} ms=${rec.ms ?? '-'}`)
  }

  const st = reconcile(manifest, records)
  const summary = {
    ...config, suiteVersion, manifestDigest: manifest.digest,
    scheduled: st.scheduled, executed: st.executed, complete: st.complete,
    tokens: records.reduce((a, r) => ({ input: a.input + (r.inputTokens ?? 0), output: a.output + (r.outputTokens ?? 0) }), { input: 0, output: 0 }),
    ...summarize(manifest, records),
    state: { missing: st.missing.length, duplicates: st.duplicates.length, invalid: st.invalid.length },
  }
  checkpoint(STATE_PATH, { manifestDigest: manifest.digest, config, records: records.map(sanitize), summary })
  console.log(JSON.stringify(summary, null, 2))
}

main().catch(error => { console.error(`error: ${String(error?.message ?? error)}`); process.exitCode = 1 })
