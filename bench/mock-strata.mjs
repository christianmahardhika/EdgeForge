// bench/mock-strata.mjs — throwaway verification server (not part of the campaign).
// Serves the pinned model id and answers with a *compliant* payload for H1/H2/H5
// and a deliberately wrong-but-valid payload for the rest, so a --dry-style
// end-to-end run proves the pipeline records real PASS and real FAIL.
import { createServer } from 'node:http'
import { fixturePrompt, MODEL } from './task-catalog.mjs'
import { HYPOTHESES } from './campaign-matrix.mjs'
import { queueH5 } from './fixtures/H5.mjs'

const PORT = Number(process.env.MOCK_PORT ?? 18080)

// Index every prompt the campaign can send, so the mock can look up which
// (h, caseId, arm) it is answering.
const index = new Map()
for (const [h, spec] of Object.entries(HYPOTHESES)) {
  if (h === 'H10') continue
  for (const caseId of spec.cases) for (const arm of spec.arms) {
    try { index.set(fixturePrompt({ hypothesis: h, caseId, arm }), { h, caseId, arm }) } catch { /* blocked */ }
  }
}

const traces = JSON.parse((await import('node:fs')).readFileSync(new URL('./cases/S11.json', import.meta.url), 'utf8')).traces
const measure = (probe, trace) => probe === 'jobs' ? new Set(trace.map(r => r.job)).size
  : probe === 'attempts' ? Math.max(...trace.map(r => r.attempt))
  : probe === 'charges' ? trace.filter(r => r.charged).length : null

function h2(variant) {
  const probe = ['jobs', 'attempts', 'charges'].find(p => measure(p, traces.a) !== measure(p, traces.b))
  return { cause: variant === 'a' ? 'duplicate-dispatch' : 'worker-retry', probe, observed: measure(probe, traces[variant]) }
}

function h5(size) {
  // taskFor() defaults H5 to dependent mode; the harness parses the same prompt
  // to rebuild the queue, so the mock must match that mode exactly.
  const q = queueH5('dependent', size, 0)
  const expected = new Map()
  for (const t of q.tasks) {
    const start = t.after ? expected.get(t.after) : t.opening
    expected.set(t.id, t.movements.reduce((s, d) => Math.max(0, s + d), start))
  }
  // Deliberately OMITS `tasks` to prove the harness supplies the queue (D3).
  return { mode: q.mode, size: q.size, checkpoints: q.tasks.map(t => ({ [t.id]: expected.get(t.id) })), final: Object.fromEntries(expected) }
}

const h1 = { firstReturn: 'AUD-4831', auditId: 'AUD-4831', exportTime: 'UTC', uiTime: 'local', schemaChanged: false, nextAction: 'test UTC export' }

// MOCK_FLAKY=1: every other answer to the same cell is deliberately wrong, so the
// determinism report (mixed PASS/FAIL per cell across replicates) is exercised.
let n = 0
const WRONG_H2 = { cause: 'worker-retry', probe: 'jobs', observed: 1 }

function answer({ h, caseId, arm }) {
  const flaky = process.env.MOCK_FLAKY === '1' && (n++ % 2 === 1)
  if (h === 'H1') return h1
  if (h === 'H2') return flaky ? WRONG_H2 : h2(caseId.endsWith('-a') ? 'a' : 'b')
  if (h === 'H5') return h5(Number(caseId.split('-')[1]))
  // Valid JSON, but no oracle can pass it: proves FAIL is still reachable.
  return { checks: [], required: [], reviews: [], patches: [], diagnosisCorrect: false, firstPatchPass: false, finalPass: false, probeValid: false, assigned: 0 }
}

createServer((req, res) => {
  if (req.url === '/v1/models') {
    res.writeHead(200, { 'content-type': 'application/json' })
    return res.end(JSON.stringify({ data: [{ id: MODEL }] }))
  }
  let body = ''
  req.on('data', c => { body += c })
  req.on('end', () => {
    const parsed = JSON.parse(body)
    const prompt = parsed.messages[0].content
    const cell = index.get(prompt)
    const payload = cell ? answer(cell) : { error: 'unknown prompt' }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({
      model: MODEL,
      choices: [{ message: { role: 'assistant', content: JSON.stringify(payload) }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 100, completion_tokens: 50 },
    }))
  })
}).listen(PORT, '127.0.0.1', () => console.log(`mock strata on 127.0.0.1:${PORT}`))
