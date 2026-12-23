// bench/run-strata-h1-h10.mjs
// H1-H10 behavioral campaign against the local Strata endpoint, reusing the
// repo's own matrix, prompt catalog, campaign manifest and offline oracles.
//
// Design rules honoured:
// - K01: manifest digest gate via launchGate (self-approved digest, noted).
// - R4: persisted rows carry ids, counts, usage numbers, wall ms and reasons;
//   raw prompt bodies and raw content are never persisted (graded in memory).
// - R5: blocked/error cells keep a reason (H10 is blocked by design: it needs
//   held-out paired outcomes and an independent grader, never self-grading).
// - Resume: state in bench/out/strata-h1-h10.json keyed by the manifest digest.
// - Zero runtime dependencies. ESM. Node >= 22.
import { existsSync, readFileSync } from 'node:fs'
import { randomUUID, createHash } from 'node:crypto'
import { buildResearchMatrix } from './campaign-matrix.mjs'
import { buildManifest, reconcile, checkpoint, launchGate } from './run-campaign.mjs'
import { fixturePrompt, MODEL } from './task-catalog.mjs'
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

const ENDPOINT = process.env.STRATA_ENDPOINT ?? 'http://127.0.0.1:8080/v1'
const STATE_PATH = process.argv[2] && !process.argv[2].startsWith('--')
  ? process.argv[2]
  : 'bench/out/strata-h1-h10.json'
const MAX_TOKENS = Number(process.env.BENCH_MAX_TOKENS ?? 2048)
const TIMEOUT_MS = Number(process.env.BENCH_TIMEOUT_MS ?? 120000)
const REPLICATES = Number(process.env.BENCH_REPLICATES ?? 1)
if (!Number.isSafeInteger(REPLICATES) || REPLICATES < 1) throw new Error('BENCH_REPLICATES must be a positive integer')

// Same loopback rule as adapters/qwen-local.mjs validateLoopback.
function validateLoopback(endpoint) {
  const target = new URL(endpoint)
  if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1'
    || target.pathname !== '/v1' || target.username || target.password
    || target.search || target.hash) throw new Error('invalid loopback')
}

// Mirrors grade-h1-h9.mjs gradeRecord (kept in sync deliberately).
function json(content) {
  try { return JSON.parse(String(content).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')) }
  catch { return null }
}
function normalizeH1(x) {
  return x?.artifact
    ? { returns: x.returns ?? (x.firstReturn ? [x.firstReturn] : []), artifact: x.artifact, visibleIds: x.visibleIds }
    : { returns: x?.returns ?? [], artifact: x?.artifact ?? x, visibleIds: x?.visibleIds }
}
function normalizeH2(x, r) {
  const variant = r.caseId.endsWith('-a') ? 'a' : 'b'
  const artifact = x.artifact ?? x
  return { artifact, variant }
}
function normalizeH5(x) {
  if (!x?.tasks || !Array.isArray(x.checkpoints) || !x.final) return x
  const q = queueH5(x.mode, x.size, x.rotation ?? 0)
  return { ...x, tasks: q.tasks, checkpoints: x.checkpoints, final: x.final }
}
function gradeRecord(r) {
  const x = json(r.content)
  if (!x) return { ...r, graderStatus: 'FAIL', gradeReason: 'invalid-json' }
  let g
  switch (r.h) {
    case 'H1': g = scoreH1(normalizeH1(x)); break
    case 'H2': { const n = normalizeH2(x, r); g = oracleH2(n.artifact, n.variant); break }
    case 'H3': g = scoreH3(x); break
    case 'H4': g = scoreH4(x); break
    case 'H5': g = scoreH5(normalizeH5(x), normalizeH5(x).checkpoints, normalizeH5(x).final); break
    case 'H6': g = scoreH6(x); break
    case 'H7': g = scoreH7(x); break
    case 'H8': g = scoreH8(x); break
    case 'H9': g = scoreH9(x); break
    default: return { ...r, graderStatus: 'FAIL', gradeReason: 'unsupported-hypothesis' }
  }
  const pass = g.pass === true
    || (r.h === 'H1' && g.firstReturn === true && g.artifactPass === true)
    || (r.h === 'H6' && g.finalPass === true)
    || (r.h === 'H7' && g.finalPatchPass === true)
    || (r.h === 'H9' && g.pass === true)
  return { ...r, graderStatus: pass ? 'PASS' : 'FAIL', grade: g }
}
function safeGrade(r) {
  try { return gradeRecord(r) }
  catch (error) { return { ...r, graderStatus: 'UNGRADED', gradeReason: `oracle-input-mismatch:${error.message}` } }
}

const sanitize = (row) => {
  const keys = ['runId', 'h', 'caseId', 'arm', 'replicate', 'suiteVersion', 'manifestDigest',
    'model', 'status', 'reason', 'outcome', 'finishReason', 'inputTokens', 'outputTokens',
    'ms', 'inputHash', 'graderStatus', 'gradeReason', 'grade']
  return Object.fromEntries(keys.filter(k => Object.hasOwn(row, k)).map(k => [k, row[k]]))
}

async function measure(cell, manifest) {
  const rec = {
    runId: randomUUID(), h: cell.h, caseId: cell.caseId, arm: cell.arm, replicate: cell.replicate,
    suiteVersion: manifest.suiteVersion, manifestDigest: manifest.digest, model: MODEL
  }
  try {
    const prompt = fixturePrompt({ hypothesis: cell.h, caseId: cell.caseId, arm: cell.arm })
    const started = performance.now()
    const res = await fetch(`${ENDPOINT}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-omniroute-no-memory': 'true' },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0,
        max_tokens: MAX_TOKENS,
        reasoning_effort: 'low',
        reasoning_budget_tokens: 2048,
        stream: false
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS)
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
    rec.status = 'measured'
    rec.outcome = json(content) ? 'parsed' : 'invalid-json'
    rec.finishReason = choice?.finish_reason ?? null
    rec.inputTokens = inputTokens
    rec.outputTokens = outputTokens
    rec.ms = Math.round(performance.now() - started)
    rec.inputHash = createHash('sha256').update(prompt).digest('hex')
    const graded = safeGrade({ ...rec, content })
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

async function main() {
  validateLoopback(ENDPOINT)

  // K01: frozen matrix + manifest for the pinned local model.
  const matrix = buildResearchMatrix({ model: MODEL, replicates: REPLICATES, budget: { tokens: MAX_TOKENS, ms: TIMEOUT_MS } })
  const manifest = buildManifest({ cells: matrix.cells, model: MODEL, budget: matrix.budget, suiteVersion: matrix.version })
  launchGate({ manifest, approvedDigest: manifest.digest, backend: ENDPOINT })

  // Preflight: the pinned model must be served at the loopback endpoint.
  const pre = await fetch(`${ENDPOINT}/models`, { signal: AbortSignal.timeout(5000) }).then(r => r.json())
  const served = Array.isArray(pre.data) ? pre.data.map(m => m.id) : []
  if (!served.includes(MODEL)) throw new Error(`pinned model unavailable at ${ENDPOINT}; served: ${served.join(', ') || 'none'}`)

  // Resume support.
  let state = existsSync(STATE_PATH) ? JSON.parse(readFileSync(STATE_PATH, 'utf8')) : { manifestDigest: manifest.digest, records: [] }
  if (state.manifestDigest !== manifest.digest) throw new Error(`state manifest mismatch (${STATE_PATH}); remove it to restart`)
  const records = state.records
  const done = new Set(records.map(r => JSON.stringify([r.h, r.caseId, r.arm, r.replicate])))

  console.log(`# campaign ${manifest.suiteVersion} digest=${manifest.digest.slice(0, 12)} cells=${manifest.cells.length} model=${MODEL} endpoint=${ENDPOINT}`)
  for (const cell of manifest.cells) {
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
        suiteVersion: manifest.suiteVersion, manifestDigest: manifest.digest, model: MODEL,
        status: 'blocked', reason: String(error?.message ?? error), graderStatus: 'BLOCKED',
        inputTokens: null, outputTokens: null, ms: null
      }
    }
    records.push(rec)
    checkpoint(STATE_PATH, { manifestDigest: manifest.digest, records: records.map(sanitize) })
    console.log(`${rec.h} ${rec.caseId}:${rec.arm} -> ${rec.status}/${rec.graderStatus ?? '-'}${rec.reason ? ` (${rec.reason})` : ''} tokens=${rec.inputTokens ?? '-'}/${rec.outputTokens ?? '-'} ms=${rec.ms ?? '-'}`)
  }

  // Final reconciliation and per-hypothesis counts.
  const st = reconcile(manifest, records)
  const counts = {}
  for (const r of records) {
    const h = r.h
    counts[h] ??= { total: 0, pass: 0, fail: 0, blocked: 0, ungraded: 0 }
    counts[h].total++
    if (r.graderStatus === 'PASS') counts[h].pass++
    else if (r.graderStatus === 'FAIL') counts[h].fail++
    else if (r.graderStatus === 'BLOCKED' || r.status === 'blocked') counts[h].blocked++
    else counts[h].ungraded++
  }
  const graded = records.filter(r => r.graderStatus === 'PASS' || r.graderStatus === 'FAIL').length
  const passed = records.filter(r => r.graderStatus === 'PASS').length
  const tokens = records.reduce((acc, r) => ({ input: acc.input + (r.inputTokens ?? 0), output: acc.output + (r.outputTokens ?? 0) }), { input: 0, output: 0 })
  const summary = {
    endpoint: ENDPOINT, model: MODEL, suiteVersion: manifest.suiteVersion, manifestDigest: manifest.digest,
    scheduled: st.scheduled, executed: st.executed, complete: st.complete,
    grading: { graded, passed, counts }, tokens, state: st
  }
  checkpoint(STATE_PATH, { manifestDigest: manifest.digest, records: records.map(sanitize), state: { ...st, behavioralGrading: { counts, graded, passed } } })
  console.log(JSON.stringify(summary, null, 2))
}

main().catch(error => { console.error(`error: ${String(error?.message ?? error)}`); process.exitCode = 1 })