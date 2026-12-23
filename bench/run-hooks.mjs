// bench/run-hooks.mjs
// D-runtime feasibility lane (cards D01, D02, D13-D18) under the live host.
//
// Topology (B-2/LN-021 pattern, bench/run-repair.mjs): serve child via
// `opencode.cmd serve --hostname 127.0.0.1 --port <p>` (shell spawn, Basic
// auth via OPENCODE_SERVER_PASSWORD), turn driver via the v2 HTTP API
// (POST /api/session, /prompt, /compact), completion verified read-only from
// the arm DB with an assistant baseline count (LN-022 lesson 1). Wire chain:
// serve -> cap1 -> cap2 -> :8080 (upstream strata). The capture proxy records
// {path, bytes, digest, at, parsed}; attribution uses timestamped windows
// (LN-022 lesson 4), not max-bytes alone.
//
// Arms:
//   P — repaired plugin {agents:['build'], projection:{binding}}; the binding
//       is rebuilt at every serve restart from learned DB ids (turn 1 rows ->
//       path B, later turns -> path A). Phases:
//         phase 1 (no projection option): turns T1-T3 learn ids; D01 checks
//           synthetic note markers on the wire (mutable request surface).
//         R1 (D02): restart with the learned binding; id stability across the
//           restart is checked via probe events + DB + the HTTP API; turn T4
//           applies the projection (D13 wire inspection: A present, B detail
//           absent, bypass reason recorded from serve stderr when bypassed).
//         R2/R3 (D15): bind T4/T5 ids; T5 forces two parallel bash calls; T6
//           inspects group integrity (orphans, unclosed, duplicates, order).
//         compaction + R4 (D16): the summary id is bound to path A; T7
//           inspects the post-compaction wire (summary retained, B-detail
//           contamination measured).
//         S_X sentinel + T8 (D17): zero cross-session markers.
//   C — control {agents:[]} (pure native append): turns T1'-T4' with the same
//       texts; D14 compares stored ids/composition against arm P.
//
// Prompt-id probe: prompts carry an extra `id` field (host-shaped, 26 chars
// after the prefix). The DB row id is read back after the turn. If the host
// honours it, the binding can pre-map the current request; otherwise the
// current id is unmapped and the projection bypasses with unmapped-id:<id>
// — recorded, never claimed as a successful projection (design R5). The
// prompt response's data.id is also recorded as the HTTP public surface.
//
// Verdict inputs are markers/ids/counts/digests/timings only (design R4): no
// raw prompt bodies. Absent results carry a reason (R5). D01 is the lane
// gate: if the mutable request surface is absent, downstream cards are
// skipped with the reason recorded.
// Zero dependencies. ESM. Node >= 22.
import { createHash } from 'node:crypto'
import { createServer, request as httpRequest } from 'node:http'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { execFileSync, execFile, spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const benchDir = dirname(fileURLToPath(import.meta.url))
const repoRoot = dirname(benchDir)
const HOST_CMD = process.env.HOST_CMD ?? 'opencode.cmd'
const MODEL_BARE = 'qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated'
const OBS_PROVIDER = 'strataobs'
const OBS_MODEL = `${OBS_PROVIDER}/${MODEL_BARE}#low`
const UPSTREAM_URL = 'http://127.0.0.1:8080/v1'
const GLOBAL_CONFIG = join(process.env.USERPROFILE, '.config', 'opencode', 'opencode.json')
const MARKERS = JSON.parse(await readFile(join(benchDir, 'fixtures', 'markers.json'), 'utf8'))
const TIMEOUT_MS = Number(process.env.HOOKS_TIMEOUT_MS ?? 120000)
const SENTINEL = 'EDGE-D17-SENTINEL'
const D01_MARKER = 'EDGE-D01-MUTABLE'
const PATH_A = 'path-a'
const PATH_B = 'path-b'

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')
const stripBom = (text) => text.replace(/^\uFEFF/, '')
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const q = (s) => `"${s}"`
const killTree = (pid) => new Promise((resolve) => execFile('taskkill.exe', ['/PID', String(pid), '/T', '/F'], () => resolve()))
// Host id shape confirmed from C-lane probe.jsonl: msg_ + 9 hex + 001 + 14
// alnum (30 chars total). Mimic that shape exactly so a host-side rejection
// would be evidence about id handling, not a harness artifact (design R5).
const promptIdFor = (n) => `msg_000000000001${String(n).padStart(14, '0')}`

function countOccurrences(text, needle) {
  if (!text) return 0
  let count = 0
  let index = text.indexOf(needle)
  while (index !== -1) { count += 1; index = text.indexOf(needle, index + needle.length) }
  return count
}

// ---- capture proxy (B-2 pattern) --------------------------------------------
function startCapture(targetPort) {
  const captured = []
  const server = createServer((req, res) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('error', () => { if (!res.headersSent) res.writeHead(400); res.end() })
    req.on('end', () => {
      const raw = Buffer.concat(chunks)
      let parsed = null
      try { parsed = JSON.parse(raw.toString('utf8')) } catch { /* non-JSON */ }
      captured.push({ path: req.url, bytes: raw.length, digest: sha256(raw), at: Date.now(), parsed })
      const headers = { ...req.headers }
      delete headers.connection
      delete headers['keep-alive']
      const up = request_up(targetPort, req, headers, res)
      up.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end() })
      up.end(raw)
    })
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, captured, port: server.address().port }))
  })
}
function request_up(targetPort, req, headers, res) {
  return httpRequest({ host: '127.0.0.1', port: targetPort, path: req.url, method: req.method, headers }, (ures) => {
    res.writeHead(ures.statusCode ?? 502, ures.headers)
    ures.pipe(res)
  })
}

// ---- serve + HTTP turn driver (B-2 pattern, LN-021) --------------------------
const serveAuth = (password) => 'Basic ' + Buffer.from(`opencode:${password}`).toString('base64')

// D re-grade lane (run-3 artifact): arm C's serve child died on a cold start
// before the first turn and the turn record was discarded, so the cause went
// unrecorded. Readiness deadline raised 60s -> 120s with one bounded retry per
// call; the retry count and the first attempt's error are recorded on the
// project (D14 records the serve outcome).
async function ensureServe(project) {
  if (project.serve && project.serve.alive) return project.serve
  project.serveRetries = project.serveRetries ?? 0
  try {
    return await spawnServe(project)
  } catch (err) {
    project.serveRetries += 1
    project.serveRetryNote = err.message
    // The failed child may still be flagged alive (exit event pending); mark
    // it dead so the retry cannot return a dead serve on the alive check.
    if (project.serve) project.serve.alive = false
    return await spawnServe(project)
  }
}

async function spawnServe(project) {
  const port = 4900 + Math.floor(Math.random() * 90)
  const password = `hooks-${Math.random().toString(36).slice(2, 12)}`
  const cmdLine = [HOST_CMD, 'serve', '--hostname', '127.0.0.1', '--port', String(port)].map(q).join(' ')
  // Node >= 22 rejects array-array spawn of .cmd shims; spawn through the shell
  // (B-2 pattern). The serve child receives its Basic-auth password via env.
  const child = spawn(cmdLine, { cwd: project.dir, shell: true, env: { ...process.env, ...project.env, OPENCODE_SERVER_PASSWORD: password } })
  if (!project.stderrLines) project.stderrLines = []
  child.stderr?.on('data', (chunk) => {
    for (const line of String(chunk).split('\n')) {
      const trimmed = line.trim()
      if (trimmed) project.stderrLines.push({ at: Date.now(), line: line.slice(0, 300) })
    }
    if (project.stderrLines.length > 1500) project.stderrLines.splice(0, project.stderrLines.length - 1500)
  })
  const serve = { child, port, password, alive: true, startedAt: Date.now() }
  child.on('exit', () => { serve.alive = false })
  // Assign before polling so teardown can kill the tree even when the serve
  // never becomes ready (a failed run must not orphan the child).
  project.serve = serve
  const auth = serveAuth(password)
  const deadline = Date.now() + 120000
  let ready = false
  while (Date.now() < deadline) {
    if (!serve.alive) break
    const status = await new Promise((resolve) => {
      const req = httpRequest({ host: '127.0.0.1', port, path: '/api/info', method: 'GET', headers: { authorization: auth }, timeout: 2000 }, (res) => { res.resume(); res.on('end', () => resolve(res.statusCode ?? 0)) })
      req.on('error', () => resolve(0))
      req.on('timeout', () => { req.destroy(); resolve(0) })
      req.end()
    })
    if (status === 200) { ready = true; break }
    await sleep(500)
  }
  if (!ready) {
    if (serve.alive) await killTree(child.pid)
    throw new Error(`serve not ready within 120s (port ${port})`)
  }
  return serve
}
function serveApi(project, method, path, body) {
  const serve = project.serve
  if (!serve) throw new Error('serveApi without ensureServe')
  const data = body === undefined ? undefined : JSON.stringify(body)
  const headers = { authorization: serveAuth(serve.password) }
  if (data !== undefined) headers['content-type'] = 'application/json'
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port: serve.port, path, method, headers, timeout: 150000 }, (res) => {
      let buf = ''
      res.on('data', (c) => { buf += c })
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: buf }))
    })
    req.on('error', (err) => reject(err))
    req.on('timeout', () => { req.destroy(); reject(new Error(`api timeout ${method} ${path}`)) })
    if (data !== undefined) req.write(data)
    req.end()
  })
}

async function ensureSession(project, sessionId) {
  const got = await serveApi(project, 'GET', `/api/session/${encodeURIComponent(sessionId)}`)
  if (got.status === 200) return { created: true, status: 200 }
  let created = await serveApi(project, 'POST', '/api/session', {
    id: sessionId,
    model: { providerID: OBS_PROVIDER, id: MODEL_BARE, variant: 'low' },
    location: { directory: project.dir }
  })
  if (created.status !== 200) {
    created = await serveApi(project, 'POST', '/api/session', {
      id: sessionId,
      model: { providerID: OBS_PROVIDER, id: MODEL_BARE, variant: 'low' },
      location: { directory: project.dir }
    })
  }
  return { created: created.status === 200, status: created.status }
}

async function runTurn({ project, sessionId, message, promptId }) {
  const t0 = Date.now()
  const rec = { exit: 1, ms: 0, timedOut: false, success: false, sessionId, messageIds: [], stderr: '', promptId: promptId ?? null, apiMessageId: null }
  try {
    await ensureServe(project)
    const session = await ensureSession(project, sessionId)
    if (!session.created) { rec.stderr = `session ${session.status}`; rec.ms = Date.now() - t0; return rec }
    // Resume safety (LN-022 lesson 1): count existing assistant rows so the
    // poll waits for THIS turn's assistant row, not the previous turn's.
    rec.baseline = 0
    if (existsSync(project.dbPath)) {
      try {
        const d = new DatabaseSync(project.dbPath, { readOnly: true })
        rec.baseline = d.prepare('SELECT COUNT(*) AS n FROM session_message WHERE session_id = ? AND type = ?').get(sessionId, 'assistant')?.n ?? 0
        d.close()
      } catch { rec.baseline = 0 }
    }
    let prompt = await serveApi(project, 'POST', `/api/session/${encodeURIComponent(sessionId)}/prompt`, promptId ? { text: message, id: promptId } : { text: message })
    if (prompt.status !== 200 && promptId) {
      // The host rejected the explicit message id (strict schema). Record the
      // rejection and retry once without it so the turn still runs (design R5).
      rec.promptIdRejected = true
      rec.promptStatusWithId = prompt.status
      prompt = await serveApi(project, 'POST', `/api/session/${encodeURIComponent(sessionId)}/prompt`, { text: message })
    }
    rec.promptStatus = prompt.status
    if (prompt.status !== 200) { rec.stderr = `prompt ${prompt.status}`; rec.ms = Date.now() - t0; return rec }
    try { rec.apiMessageId = JSON.parse(prompt.body)?.data?.id ?? null } catch { /* no id in response */ }
    const db = new DatabaseSync(project.dbPath, { readOnly: true })
    const deadline = t0 + TIMEOUT_MS
    let done = false
    while (Date.now() < deadline) {
      await sleep(2500)
      try {
        const rows = db.prepare('SELECT id, type, data FROM session_message WHERE session_id = ? ORDER BY rowid').all(sessionId)
        const assistants = rows.filter((r) => r.type === 'assistant')
        if (assistants.length > rec.baseline) {
          let last = null
          try { last = JSON.parse(String(assistants[assistants.length - 1].data ?? '{}')) } catch { /* ignore */ }
          const tok = last?.tokens ?? last?.usage ?? null
          const sum = tok ? Number(tok.input ?? 0) + Number(tok.output ?? 0) + Number(tok.reasoning ?? 0) : 0
          if (sum > 0) { done = true; rec.messageIds = [...new Set(rows.map((r) => String(r.id)))] }
        }
      } catch (err) { rec.stderr += ` db: ${err.message}` }
      if (done) break
    }
    db.close()
    if (!done) {
      rec.timedOut = true
      try { await serveApi(project, 'POST', `/api/session/${encodeURIComponent(sessionId)}/interrupt`, {}) } catch { /* best effort */ }
    }
    rec.exit = done ? 0 : 124
    rec.success = done
  } catch (err) { rec.stderr += ` harness: ${err.message}` }
  rec.ms = Date.now() - t0
  return rec
}

// ---- read-only DB view (B-2 pattern) ----------------------------------------
function readDb(dbPath) {
  const out = { exists: existsSync(dbPath), sessions: [], messages: [], error: null }
  if (!out.exists) return out
  try {
    const db = new DatabaseSync(dbPath, { readOnly: true })
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name)
    if (tables.includes('session_v2')) out.sessions = db.prepare('SELECT * FROM session_v2').all()
    if (tables.includes('session')) out.sessions = db.prepare('SELECT * FROM session').all()
    if (tables.includes('session_message')) out.messages = db.prepare('SELECT * FROM session_message').all()
    db.close()
  } catch (err) { out.error = String(err && err.message) }
  return out
}
function sessionRows(db, sessionId) {
  return db.messages
    .filter((m) => String(m.session_id ?? '') === String(sessionId))
    .map((row) => {
      let data = null
      try { data = JSON.parse(String(row.data ?? '{}')) } catch { /* ignore */ }
      return { id: String(row.id), type: String(row.type), created: data?.time?.created ?? null, data }
    })
}

// ---- message text helpers (B-2 pattern) -------------------------------------
function textOf(message) {
  if (!message) return ''
  if (typeof message.content === 'string') return message.content
  if (Array.isArray(message.content)) return message.content.map((p) => (p && typeof p.text) ? String(p.text) : '').join('\n')
  return ''
}
function systemText(parsed) {
  const sys = (parsed?.messages ?? []).find((m) => m && m.role === 'system')
  return textOf(sys)
}
function userTexts(parsed) {
  return (parsed?.messages ?? []).filter((m) => m && m.role === 'user').map(textOf)
}
function findTurnMain(capturedWindow, needle) {
  const candidates = capturedWindow.filter((c) => c.parsed && Array.isArray(c.parsed.messages) && c.parsed.model)
  if (candidates.length === 0) return null
  if (needle) {
    const hits = candidates.filter((c) => userTexts(c.parsed).some((t) => t.includes(needle)))
    if (hits.length > 0) return hits.reduce((a, b) => (b.bytes > a.bytes ? b : a))
  }
  return candidates.reduce((a, b) => (b.bytes > a.bytes ? b : a))
}
function describeWindow(capturedWindow) {
  return capturedWindow.map((c) => ({ at: new Date(c.at).toISOString(), bytes: c.bytes, messages: Array.isArray(c.parsed?.messages) ? c.parsed.messages.length : null }))
}

// ---- plugin packaging -------------------------------------------------------
// Copy the REPAIRED plugin (working tree) into a package dir. index.mjs
// imports ./storage.mjs and ./src/project.mjs, so all five files ship
// (LN-021: a missing file fails silently).
async function copyHeadPlugin(dest) {
  await mkdir(join(dest, 'src'), { recursive: true })
  const digests = {}
  for (const name of ['package.json', 'index.mjs', 'cli.mjs', 'storage.mjs']) {
    const buf = await readFile(join(repoRoot, name))
    digests[name] = sha256(buf)
    await writeFile(join(dest, name), buf)
  }
  const sp = await readFile(join(repoRoot, 'src', 'project.mjs'))
  digests['src/project.mjs'] = sha256(sp)
  await writeFile(join(dest, 'src', 'project.mjs'), sp)
  return digests
}

async function makeProbePackage(dir) {
  const pkgDir = join(dir, 'probe-pkg')
  await mkdir(pkgDir, { recursive: true })
  await copyFile(join(benchDir, 'probe.mjs'), join(pkgDir, 'probe.mjs'))
  await writeFile(join(pkgDir, 'package.json'), JSON.stringify({
    name: 'bench-probe', version: '0.0.0', private: true, exports: './probe.mjs'
  }, null, 2))
  return pkgDir
}

// ---- note helpers -----------------------------------------------------------
function notePathFor(dir, sessionId) {
  const suffix = sha256(Buffer.from(String(sessionId))).slice(0, 16)
  return join(dir, '.opencode', 'cmp', 'sessions', `session-${sessionId}-${suffix}.md`)
}
function listNoteFiles(dir) {
  const base = join(dir, '.opencode', 'cmp', 'sessions')
  if (!existsSync(base)) return []
  return readdirSync(base)
}
function benchNote() {
  return [
    '# CMP note (bench)', '', '## Facts',
    `- Fact 1: ${MARKERS.a.title} (synthetic bench fact)`,
    `- Fact 2: ${MARKERS.b.title} (synthetic bench fact)`,
    `- Fact 3: ${D01_MARKER} (synthetic bench fact, D01 mutable-surface marker)`,
    '', '## Next steps', '- none (bench)'
  ].join('\n')
}

// ---- probe / stderr helpers -------------------------------------------------
function probeEvents(project, kind, sessionId) {
  if (!existsSync(project.probeOutFile)) return []
  return readFileSync(project.probeOutFile, 'utf8').split('\n').filter(Boolean)
    .flatMap((line) => { try { return [JSON.parse(line)] } catch { return [] } })
    .filter((e) => e.kind === kind && String(e.sessionID ?? '') === String(sessionId))
}
function edgeforgeLines(project, sinceAt) {
  return (project.stderrLines ?? [])
    .filter((l) => l.line.includes('[edgeforge]') && (!sinceAt || l.at >= sinceAt))
    .map((l) => ({ at: new Date(l.at).toISOString(), line: String(l.line).slice(0, 200) }))
}

// ---- shared compact helper (LN-021: probe events are the co-signal) ---------
async function compactOnce(project, sid, wantEvents, deadlineMs) {
  const t0 = Date.now()
  let comp = { status: 0, body: '' }
  try { comp = await serveApi(project, 'POST', `/api/session/${encodeURIComponent(sid)}/compact`, {}) } catch { /* recorded below */ }
  let compacting = null
  const deadline = Date.now() + deadlineMs
  while (Date.now() < deadline) {
    await sleep(2000)
    const db = readDb(project.dbPath)
    const row = db.sessions.find((s) => String(s.id) === sid) ?? null
    compacting = row ? row.time_compacting ?? null : null
    if (compacting != null) break
    if (probeEvents(project, 'compaction', sid).length >= wantEvents) break
  }
  return {
    status: comp.status, wallMs: Date.now() - t0,
    compactingSet: compacting != null,
    compEventsAfter: probeEvents(project, 'compaction', sid).length
  }
}

// ---- summary completion poll (D re-grade lane, run 2+3 artifact) ------------
// Runs 2 and 3 restarted serve immediately after the compaction co-signal,
// killing the native summary mid-flight (DB row status "failed", error
// compaction.interrupted, no summary text). Poll the compaction row until
// status is not "failed" AND summary text is present, or the deadline passes;
// record which outcome happened. "failed" is terminal (stop polling early).
async function waitForSummary(project, sessionId, rowsBefore, deadlineMs) {
  const t0 = Date.now()
  const deadline = t0 + deadlineMs
  let row = null
  let lastStatus = null
  while (Date.now() < deadline) {
    await sleep(2000)
    const rows = sessionRows(readDb(project.dbPath), sessionId)
    const newRow = rows.slice(rowsBefore).find((r) => r.type === 'compaction' || r.type === 'summary') ?? null
    if (!newRow) continue
    row = newRow
    lastStatus = row.data?.status ?? null
    const summaryText = typeof row.data?.summary === 'string' ? row.data.summary
      : typeof row.data?.text === 'string' ? row.data.text : ''
    if (lastStatus === 'failed') return { outcome: 'failed', row, summaryText, lastStatus, wallMs: Date.now() - t0 }
    if (summaryText.length > 0) return { outcome: 'completed', row, summaryText, lastStatus, wallMs: Date.now() - t0 }
  }
  const summaryText = row
    ? (typeof row.data?.summary === 'string' ? row.data.summary
      : typeof row.data?.text === 'string' ? row.data.text : '')
    : ''
  return { outcome: row ? 'deadline' : 'no-row', row, summaryText, lastStatus, wallMs: Date.now() - t0 }
}

// ---- binding ----------------------------------------------------------------
// Paths: exactly one 'full' (active, path A); path B 'preserved'. Marker-free
// titles so the [CMP map] line never carries a bench marker.
function bindingFromOwned(ownedIds) {
  const aIds = []
  const bIds = []
  for (const [id, path] of ownedIds.entries()) {
    if (path === PATH_A) aIds.push(id)
    else bIds.push(id)
  }
  return {
    active: PATH_A,
    paths: [
      { id: PATH_A, title: 'Export', state: 'full', messageIds: aIds },
      { id: PATH_B, title: 'Docs', state: 'preserved', messageIds: bIds }
    ]
  }
}

// ---- turn texts -------------------------------------------------------------
const turnText = (n, label, markers) =>
  `Bench D ${label} turn ${n}: reply with exactly one word: pong. ${markers.join(' ')}`
// Arm P session content assignment:
//   T1 -> path B (B title + B detail)     T2 -> path A (A title + A detail-UTC)
//   T3 -> path A (A detail-SCHEMA)        T4 -> path A (A title; apply turn)
//   T5 -> parallel tools, bound to path A T6/T7/T8 -> path A current turns.

// ---- main -------------------------------------------------------------------
const startedAt = new Date().toISOString()
let headCommit = null
try { headCommit = execFileSync('git.exe', ['rev-parse', '--short', 'HEAD'], { cwd: repoRoot, encoding: 'utf8' }).trim() } catch { /* best effort */ }
const headDigests = {}
for (const name of ['index.mjs', 'cli.mjs', 'storage.mjs', 'package.json']) {
  headDigests[name] = sha256(readFileSync(join(repoRoot, name)))
}
headDigests['src/project.mjs'] = sha256(readFileSync(join(repoRoot, 'src', 'project.mjs')))
headDigests['bench/probe.mjs'] = sha256(readFileSync(join(benchDir, 'probe.mjs')))

const cap2 = await startCapture(8080)
const cap1 = await startCapture(cap2.port)
const pluginDir = await mkdtemp(join(tmpdir(), 'ef-hooks-plugin-'))
const pluginDigests = await copyHeadPlugin(pluginDir)

async function makeProjectReal(name, capPort, pluginDir, pluginOptions) {
  const dir = await mkdtemp(join(tmpdir(), `ef-hooks-${name}-`))
  const globalCfg = JSON.parse(stripBom(await readFile(GLOBAL_CONFIG, 'utf8')))
  const strata = globalCfg.providers.strata
  const omni = (globalCfg.plugins ?? []).find((p) => typeof p.package === 'string' && p.package.includes('omni'))
  const provider = structuredClone(strata)
  provider.name = 'Strata observed'
  provider.settings = { ...provider.settings, baseURL: `http://127.0.0.1:${capPort}/v1` }
  const cfg = { providers: { [OBS_PROVIDER]: provider }, model: OBS_MODEL, compaction: { auto: true, buffer: 16384 } }
  const plugins = []
  if (omni) plugins.push({ package: omni.package, options: omni.options })
  plugins.push({ package: fileUrl(pluginDir), options: pluginOptions })
  const probeOutFile = join(dir, 'probe.jsonl')
  const probePkg = await makeProbePackage(dir)
  plugins.push({ package: fileUrl(probePkg), options: { outFile: probeOutFile } })
  cfg.plugins = plugins
  const write = async () => writeFile(join(dir, 'opencode.json'), JSON.stringify(cfg, null, 2))
  await write()
  const env = {
    OPENCODE_DB: join(dir, 'bench.db'),
    OPENCODE_DISABLE_AUTOUPDATE: '1',
    OPENCODE_DISABLE_MODELS_FETCH: '1'
  }
  return {
    dir, env, probeOutFile, write,
    setOptions: async (options) => {
      const found = plugins.find((p) => p.package === fileUrl(pluginDir))
      if (found) {
        if (options === undefined) delete found.options
        else found.options = options
      }
      await write()
    },
    serve: null, stderrLines: [], dbPath: env.OPENCODE_DB, restarts: 0
  }
}

const P = await makeProjectReal('P', cap1.port, pluginDir, { agents: ['build'] })
const C = await makeProjectReal('C', cap1.port, pluginDir, { agents: [] })
const sidP = `ses_d_p_${Date.now() % 1000000}`
const sidC = `ses_d_c_${Date.now() % 1000000}`
const sidX = `ses_d_x_${Date.now() % 1000000}`
const ownedIds = new Map()
const learned = { t1RowIds: [] }
const results = {}

async function restartWithBinding(project) {
  await project.setOptions({ agents: ['build'], projection: { binding: bindingFromOwned(ownedIds) } })
  if (project.serve && project.serve.alive) await killTree(project.serve.child.pid)
  project.serve = null
  project.restarts += 1
  await ensureServe(project)
  return project.serve.startedAt
}

function skip(card, reason) {
  results[card] = { id: card, status: 'skipped', reasons: [reason] }
}

// ============================ D01 + phase 1 ==================================
// Phase 1 (no projection): T1-T3 on session P with a pre-written note. D01
// proves the mutable request surface with synthetic markers: the note facts
// (including D01_MARKER) must appear in the wire system text. Also probes
// whether the host honours an explicit prompt `id`.
{
  const t = { id: 'D01', status: 'partial', reasons: [] }
  results.D01 = t
  try {
    await ensureServe(P)
    await mkdir(join(P.dir, '.opencode', 'cmp', 'sessions'), { recursive: true })
    await writeFile(notePathFor(P.dir, sidP), benchNote())
    const texts = [
      turnText(1, 'P1', [MARKERS.b.title, MARKERS.b.details[0]]),
      turnText(2, 'P1', [MARKERS.a.title, MARKERS.a.details[0]]),
      turnText(3, 'P1', [MARKERS.a.details[1]])
    ]
    const promptIds = [1, 2, 3].map((n) => promptIdFor(n))
    const start1 = cap1.captured.length
    const t1 = await runTurn({ project: P, sessionId: sidP, message: texts[0], promptId: promptIds[0] })
    const rows1 = sessionRows(readDb(P.dbPath), sidP)
    learned.t1RowIds = rows1.map((r) => r.id)
    for (const r of rows1) ownedIds.set(r.id, PATH_B)
    const promptHonoured = rows1.some((r) => r.id === promptIds[0])
    // T2, T3: rows not seen before -> path A.
    for (const i of [1, 2]) {
      await runTurn({ project: P, sessionId: sidP, message: texts[i], promptId: promptIds[i] })
      for (const r of sessionRows(readDb(P.dbPath), sidP)) {
        if (!ownedIds.has(r.id)) ownedIds.set(r.id, PATH_A)
      }
    }
    const main1 = findTurnMain(cap1.captured.slice(start1), MARKERS.b.title)
    const sys = main1 ? systemText(main1.parsed) : ''
    t.turn1 = { exit: t1.exit, success: t1.success, ms: t1.ms, apiMessageId: t1.apiMessageId, promptHonoured, promptIdRejected: t1.promptIdRejected ?? false }
    t.wire = {
      systemChars: sys.length,
      d01Marker: countOccurrences(sys, D01_MARKER),
      aTitleInSystem: countOccurrences(sys, MARKERS.a.title),
      bTitleInSystem: countOccurrences(sys, MARKERS.b.title),
      edgeforgeCount: countOccurrences(sys, '[edgeforge]'),
      activeLine: countOccurrences(sys, 'Active session ID'),
      window: describeWindow(cap1.captured.slice(start1))
    }
    t.promptIdBehaviour = promptHonoured ? 'honoured' : (t1.promptIdRejected ? 'rejected' : (rows1.length > 0 ? 'ignored' : 'no-rows'))
    t.proof = t1.success && t.wire.d01Marker >= 1 && t.wire.aTitleInSystem >= 1 && t.wire.bTitleInSystem >= 1
    t.status = t.proof ? 'done' : 'partial'
    if (!t.proof) t.reasons.push(`mutable surface not proven (d01Marker=${t.wire.d01Marker} aTitle=${t.wire.aTitleInSystem} bTitle=${t.wire.bTitleInSystem} turn1Success=${t1.success})`)
    t.reasons.push(`prompt-id behaviour: ${t.promptIdBehaviour}`)
    t.ownedIdsAfterPhase1 = ownedIds.size
    t.agentsObserved = probeEvents(P, 'context', sidP).map((e) => e.agent)
    t.messageFields = probeEvents(P, 'context', sidP).flatMap((e) => (e.messages ?? []).map((m) => m.fields))
  } catch (err) {
    t.status = 'blocked'
    t.reasons.push(`harness error: ${err.message}`)
  }
}

const laneOpen = results.D01?.status === 'done' && results.D01?.proof === true

// ============================ D02 ============================================
// Id stability across a serve restart on the same DB (path binding stays
// unambiguous). Pre-restart ids: probe context events + DB rows + the HTTP
// session API. Post-restart: turn T4 re-fires the context hook; compare.
{
  if (!laneOpen) { skip('D02', 'lane stopped at D01 (mutable request surface absent)'); }
  else {
    const t = { id: 'D02', status: 'partial', reasons: [] }
    results.D02 = t
    try {
      const preProbeIds = [...new Set(probeEvents(P, 'context', sidP).flatMap((e) => (e.messages ?? []).map((m) => m.id)).filter(Boolean))]
      const preDbIds = sessionRows(readDb(P.dbPath), sidP).map((r) => r.id)
      let httpStatus = null
      let httpIds = null
      try {
        const res = await serveApi(P, 'GET', `/api/session/${encodeURIComponent(sidP)}`)
        httpStatus = res.status
        if (res.status === 200) {
          const parsed = JSON.parse(res.body)
          const list = Array.isArray(parsed?.messages) ? parsed.messages : null
          httpIds = list ? list.map((m) => m?.id ?? null).filter(Boolean) : null
        }
      } catch { /* absence recorded */ }
      const preIds = [...new Set([...preProbeIds, ...preDbIds])]
      const restartAt = Date.now()
      const restartStart = Date.now()
      // D re-grade lane: the final D02 verdict is deferred to the final-
      // evaluation phase (before D18) because the id union must span ALL
      // post-restart context events (T4's projected view lacks path-B ids;
      // later native-view events carry them). Store the raw facts for that
      // phase.
      t.preProbeIds = preProbeIds
      t.preDbIds = preDbIds
      t.restartAt = restartAt
      // Pre-assign T4's prompt id into the binding so the projection can map
      // the current message IF the host honours an explicit prompt id (design
      // R5: if ignored, the phantom id is harmless and the turn bypasses with
      // unmapped-id, which is recorded, not claimed).
      ownedIds.set(promptIdFor(4), PATH_A)
      await restartWithBinding(P)
      const restartMs = Date.now() - restartStart
      const start = cap1.captured.length
      const t4StartAt = Date.now()
      const t4 = await runTurn({ project: P, sessionId: sidP, message: turnText(4, 'P1', [MARKERS.a.title]), promptId: promptIdFor(4) })
      const t4EndAt = Date.now()
      t.t4StartAt = t4StartAt
      t.t4EndAt = t4EndAt
      const allRowsT4 = sessionRows(readDb(P.dbPath), sidP)
      const t4Rows = allRowsT4.filter((r) => !preDbIds.includes(r.id))
      for (const r of allRowsT4) {
        if (!ownedIds.has(r.id)) ownedIds.set(r.id, PATH_A)
      }
      const honouredT4 = t4Rows.some((r) => r.id === promptIdFor(4))
      const postEvents = probeEvents(P, 'context', sidP).filter((e) => Date.parse(e.at) >= restartAt - 1000)
      const postIds = [...new Set(postEvents.flatMap((e) => (e.messages ?? []).map((m) => m.id)).filter(Boolean))]
      const postDbIds = sessionRows(readDb(P.dbPath), sidP).map((r) => r.id)
      const missingFromProbe = preProbeIds.filter((id) => !postIds.includes(id))
      const missingFromDb = preDbIds.filter((id) => !postDbIds.includes(id))
      const stable = t4.success && missingFromProbe.length === 0 && missingFromDb.length === 0
      t.status = stable ? 'done' : 'partial'
      if (!stable) t.reasons.push(`[mid-run] ids not stable across restart (missingProbe=${missingFromProbe.length} missingDb=${missingFromDb.length} t4Success=${t4.success}); final verdict in the final-evaluation phase`)
      t.numbers = {
        preProbeIds: preProbeIds.length, preDbIds: preDbIds.length,
        interim: {
          postProbeIds: postIds.length, postDbIds: postDbIds.length,
          missingFromProbe: missingFromProbe.length, missingFromDb: missingFromDb.length
        },
        httpSessionStatus: httpStatus, httpMessageIds: httpIds ? httpIds.length : null,
        t4: { exit: t4.exit, success: t4.success, ms: t4.ms, apiMessageId: t4.apiMessageId },
        restartMs, restarts: P.restarts
      }
      t.windowStart = start
      t.windowEnd = cap1.captured.length
      t.window = describeWindow(cap1.captured.slice(start))
      t.promptIdBehaviourForT4 = honouredT4 ? 'honoured' : 'ignored'
      t.t4RowIds = t4Rows.map((r) => r.id)
      t.reasons.push(`prompt-id behaviour at T4: ${t.promptIdBehaviourForT4}`)
    } catch (err) {
      t.status = 'blocked'
      t.reasons.push(`harness error: ${err.message}`)
    }
  }
}

// ============================ D13 ============================================
// D re-grade lane: evaluation moved to the final-evaluation phase (before
// D18) because D13 gates on D02's FINAL status, and D02's id union must span
// ALL post-restart context events. The T4 window is bounded
// [windowStart, windowEnd]: later turns (T8) carry T4's text in history, so
// an unbounded search would pick the wrong capture.
function t_windowStart() { return results.D02?.windowStart ?? 0 }
function t_windowEnd() { return results.D02?.windowEnd ?? cap1.captured.length }

// ============================ D14 ============================================
// Control arm C (agents:[], pure native append): same turn texts; compare
// stored ids and composition against arm P. No extra drift = same row-type
// pattern, no duplicate ids, no cross-arm leak, probe ids subset of DB ids.
{
  if (!laneOpen) { skip('D14', 'lane stopped at D01') }
  else {
    const t = { id: 'D14', status: 'partial', reasons: [] }
    results.D14 = t
    try {
      const texts = [
        turnText(1, 'C1', [MARKERS.b.title, MARKERS.b.details[0]]),
        turnText(2, 'C1', [MARKERS.a.title, MARKERS.a.details[0]]),
        turnText(3, 'C1', [MARKERS.a.details[1]]),
        turnText(4, 'C1', [MARKERS.a.title])
      ]
      // D re-grade lane (run-3 artifact): ensure arm C's serve is READY before
      // turn 100 and record the outcome; record every turn rec so a cold-start
      // failure has a recorded cause (run 3 discarded it).
      let serveOutcome = null
      try {
        const serve = await ensureServe(C)
        serveOutcome = { ok: true, port: serve.port, startedAt: serve.startedAt }
      } catch (err) {
        serveOutcome = { ok: false, error: err.message, retries: C.serveRetries ?? 0, firstAttemptError: C.serveRetryNote ?? null }
      }
      t.serve = serveOutcome
      const turnRecs = []
      for (let i = 0; i < texts.length; i++) {
        const rec = await runTurn({ project: C, sessionId: sidC, message: texts[i], promptId: promptIdFor(100 + i) })
        turnRecs.push({
          turn: 100 + i, exit: rec.exit, success: rec.success, ms: rec.ms,
          promptStatus: rec.promptStatus ?? null, timedOut: rec.timedOut === true,
          stderr: String(rec.stderr ?? '').trim().slice(0, 300) || null
        })
      }
      t.turnRecs = turnRecs
      const composition = (rows) => rows.reduce((acc, r) => { acc[r.type] = (acc[r.type] ?? 0) + 1; return acc }, {})
      const pDb = sessionRows(readDb(P.dbPath), sidP)
      const cDb = sessionRows(readDb(C.dbPath), sidC)
      const pIds = new Set(pDb.map((r) => r.id))
      const cIds = new Set(cDb.map((r) => r.id))
      const dupP = pDb.length !== pIds.size
      const dupC = cDb.length !== cIds.size
      const crossLeak = [...cIds].filter((id) => pIds.has(id)).length
      const probeIds = new Set(probeEvents(P, 'context', sidP).flatMap((e) => (e.messages ?? []).map((m) => m.id)).filter(Boolean))
      const probeNotPersisted = [...probeIds].filter((id) => !pIds.has(id)).length
      const compP = composition(pDb)
      const compC = composition(cDb)
      const parity = compP.user === compC.user && compP.assistant === compC.assistant && (compP.idle ?? 0) === (compC.idle ?? 0)
      const noDrift = !dupP && !dupC && crossLeak === 0 && probeNotPersisted === 0 && parity
      t.status = noDrift ? 'done' : 'partial'
      if (!noDrift) t.reasons.push(`drift detected (dupP=${dupP} dupC=${dupC} crossLeak=${crossLeak} probeNotPersisted=${probeNotPersisted} parity=${parity})`)
      const failedTurns = turnRecs.filter((r) => !r.success)
      if (failedTurns.length) {
        t.reasons.push(`arm C turn failures: ${JSON.stringify(failedTurns.map((r) => ({ turn: r.turn, exit: r.exit, ms: r.ms, timedOut: r.timedOut, stderr: r.stderr })))}`)
      }
      t.numbers = {
        compositionP: compP, compositionC: compC,
        pRows: pDb.length, cRows: cDb.length, dupP, dupC, crossLeak, probeNotPersisted, parity
      }
    } catch (err) {
      t.status = 'blocked'
      t.reasons.push(`harness error: ${err.message}`)
    }
  }
}

// ============================ D15 ============================================
// Parallel tools on arm P: R2 binds T4 rows; T5 forces two parallel bash
// calls; R3 binds T5 rows (incl. tool results); T6 inspects the wire for
// orphans, duplicates and reordering. Model non-compliance is recorded with
// a reason (R5), never split across attempts.
{
  if (!laneOpen) { skip('D15', 'lane stopped at D01') }
  else {
    const t = { id: 'D15', status: 'partial', reasons: [] }
    results.D15 = t
    try {
      // R2: bind everything learned so far (T1-T4). Pre-assign T5's prompt id
      // so the projection can map the current message if the host honours it.
      ownedIds.set(promptIdFor(5), PATH_A)
      await restartWithBinding(P)
      const startT5 = cap1.captured.length
      const toolText = turnText(5, 'P1', [MARKERS.b.details[0], MARKERS.a.details[1]]) +
        ` Then call the bash tool twice in parallel in a single response: first call with input "echo ${MARKERS.b.details[0]}", second call with input "echo ${MARKERS.a.details[1]}. Do not call any other tool."`
      const t5 = await runTurn({ project: P, sessionId: sidP, message: toolText, promptId: promptIdFor(5) })
      const t5Rows = sessionRows(readDb(P.dbPath), sidP).filter((r) => !ownedIds.has(r.id))
      for (const r of t5Rows) ownedIds.set(r.id, PATH_A)
      const t5Types = compositionOf(t5Rows)
      // Did the model issue tool calls? Inspect the assistant row data.
      const assistantRow = t5Rows.filter((r) => r.type === 'assistant').pop() ?? null
      let toolCallEvidence = null
      if (assistantRow?.data) {
        const s = JSON.stringify(assistantRow.data)
        toolCallEvidence = {
          hasToolCallsField: /"toolCalls"|"tool_calls"/.test(s),
          bashMentions: countOccurrences(s, 'bash'),
          detailMentions: countOccurrences(s, MARKERS.b.details[0]) + countOccurrences(s, MARKERS.a.details[1])
        }
      }
      // R3: bind T5 rows (incl. any tool result rows), then restart. Pre-assign
      // T6's prompt id so the projection can map the current message.
      ownedIds.set(promptIdFor(6), PATH_A)
      await restartWithBinding(P)
      const t6 = await runTurn({ project: P, sessionId: sidP, message: turnText(6, 'P1', [MARKERS.a.title]), promptId: promptIdFor(6) })
      for (const r of sessionRows(readDb(P.dbPath), sidP)) {
        if (!ownedIds.has(r.id)) ownedIds.set(r.id, PATH_A)
      }
      // Inspect every captured request in the T5/T6 windows for group
      // integrity: each call id has exactly one result, each result traces
      // to a call, no duplicates, assistant precedes its results.
      const window = cap1.captured.slice(startT5)
      const checks = []
      for (const c of window) {
        if (!c.parsed || !Array.isArray(c.parsed.messages)) continue
        const callIds = []
        const resultIds = []
        let lastAssistantIdx = -1
        let ordered = true
        c.parsed.messages.forEach((m, idx) => {
          if (m?.role === 'assistant' && Array.isArray(m.tool_calls)) {
            for (const call of m.tool_calls) { if (call?.id) { callIds.push(call.id); lastAssistantIdx = idx } }
          }
          if (m?.role === 'tool') {
            if (m.tool_call_id) resultIds.push(String(m.tool_call_id))
            if (lastAssistantIdx >= 0 && idx < lastAssistantIdx) ordered = false
          }
        })
        checks.push({
          at: new Date(c.at).toISOString(), bytes: c.bytes,
          callIds: callIds.length, resultIds: resultIds.length,
          orphans: resultIds.filter((id) => !callIds.includes(id)).length,
          unclosed: callIds.filter((id) => !resultIds.includes(id)).length,
          duplicates: resultIds.filter((id, i) => resultIds.indexOf(id) !== i).length,
          ordered
        })
      }
      const totalCalls = checks.reduce((a, c) => a + c.callIds, 0)
      const totalResults = checks.reduce((a, c) => a + c.resultIds, 0)
      const orphans = checks.reduce((a, c) => a + c.orphans, 0)
      const unclosed = checks.reduce((a, c) => a + c.unclosed, 0)
      const duplicates = checks.reduce((a, c) => a + c.duplicates, 0)
      const allOrdered = checks.every((c) => c.ordered)
      const bypassLines = edgeforgeLines(P, 0).filter((l) => l.line.includes('bypassed'))
      t.numbers = {
        t5: { exit: t5.exit, success: t5.success, ms: t5.ms, apiMessageId: t5.apiMessageId },
        t5RowTypes: t5Types, toolCallEvidence,
        t6: { exit: t6.exit, success: t6.success, ms: t6.ms },
        windowCaptures: checks.length, totalCalls, totalResults,
        orphans, unclosed, duplicates, allOrdered,
        bypassLineCount: bypassLines.length
      }
      if (totalCalls === 0) {
        t.status = 'partial'
        t.reasons.push(`parallel tools not exercised at the wire: no tool_calls in any captured request (t5Success=${t5.success}, toolCallEvidence=${JSON.stringify(toolCallEvidence)})`)
      } else if (orphans === 0 && unclosed === 0 && duplicates === 0 && allOrdered) {
        t.status = 'done'
      } else {
        t.status = 'partial'
        t.reasons.push(`group integrity failure (orphans=${orphans} unclosed=${unclosed} duplicates=${duplicates} ordered=${allOrdered})`)
      }
      t.window = describeWindow(window)
    } catch (err) {
      t.status = 'blocked'
      t.reasons.push(`harness error: ${err.message}`)
    }
  }
}
function compositionOf(rows) {
  return rows.reduce((acc, r) => { acc[r.type] = (acc[r.type] ?? 0) + 1; return acc }, {})
}

// ============================ D16 ============================================
// Native compaction on arm P: bind the summary id to path A, restart, run T7.
// Check summary retention on the wire and measure B-detail contamination
// (a native summary that resurrects B detail disproves filtering for that
// mode — protocol Experiment 1).
{
  if (!laneOpen) { skip('D16', 'lane stopped at D01') }
  else {
    const t = { id: 'D16', status: 'partial', reasons: [] }
    results.D16 = t
    try {
      const rowsBefore = sessionRows(readDb(P.dbPath), sidP).length
      const compact = await compactOnce(P, sidP, probeEvents(P, 'compaction', sidP).length + 1, 60000)
      // D re-grade lane (run-3 artifact): poll the compaction row until the
      // native summary completes (status not "failed" AND summary text
      // present) or the 60s deadline, BEFORE restarting serve; record which
      // outcome happened.
      const summaryPoll = await waitForSummary(P, sidP, rowsBefore, 60000)
      const rowsAfter = sessionRows(readDb(P.dbPath), sidP)
      const newRows = rowsAfter.slice(rowsBefore)
      const summaryRow = summaryPoll.row ?? newRows.find((r) => r.type === 'compaction') ?? newRows.find((r) => r.type === 'summary') ?? null
      if (summaryRow) ownedIds.set(summaryRow.id, PATH_A)
      for (const r of newRows) ownedIds.set(r.id, PATH_A)
      // Pre-assign T7's prompt id so the projection can map the current
      // message across the compaction restart.
      ownedIds.set(promptIdFor(7), PATH_A)
      await restartWithBinding(P)
      const start = cap1.captured.length
      const t7 = await runTurn({ project: P, sessionId: sidP, message: turnText(7, 'P1', [MARKERS.a.details[1]]), promptId: promptIdFor(7) })
      for (const r of sessionRows(readDb(P.dbPath), sidP)) {
        if (!ownedIds.has(r.id)) ownedIds.set(r.id, PATH_A)
      }
      const main = findTurnMain(cap1.captured.slice(start), turnText(7, 'P1', [MARKERS.a.details[1]]))
      const counts = main
        ? Object.fromEntries(MARKERS.allow.map((m) => [m, countOccurrences(JSON.stringify(main.parsed), m)]))
        : null
      // summaryPresent is a real observation: the summary row id OR the summary
      // text appearing in the post-compaction wire request. wireText is
      // JSON.stringify output, so raw newlines/quotes inside the summary are
      // escaped there; comparing the RAW prefix against it can never match
      // (run-4 forensics: the native summary text begins "<template>\n##
      // Objective\n..." — the first 80 chars carry newlines and quotes). Match
      // the JSON-escaped prefix, and fall back to an escaping-safe fragment of
      // the summary so a wire that omits message ids still registers presence.
      const wireText = main ? JSON.stringify(main.parsed) : ''
      const summaryText = summaryPoll.summaryText ?? ''
      const escapedPrefix = summaryText ? JSON.stringify(summaryText.slice(0, 80)).slice(1, -1) : ''
      const safeFragment = summaryText
        ? (summaryText.split(/[\n\r"\\]/).map((s) => s.trim()).find((s) => s.length >= 20) ?? '')
        : ''
      const summaryPresent = main && summaryRow
        ? countOccurrences(wireText, String(summaryRow.id)) >= 1
          || (escapedPrefix.length > 0 && countOccurrences(wireText, escapedPrefix) >= 1)
          || (safeFragment.length > 0 && countOccurrences(wireText, safeFragment) >= 1)
        : null
      t.numbers = {
        compactStatus: compact.status, compactWallMs: compact.wallMs, compactingSet: compact.compactingSet,
        compEvents: probeEvents(P, 'compaction', sidP).length,
        summaryPoll: {
          outcome: summaryPoll.outcome, lastStatus: summaryPoll.lastStatus,
          summaryTextChars: summaryPoll.summaryText.length, wallMs: summaryPoll.wallMs
        },
        summaryRowId: summaryRow?.id ?? null, summaryPresent,
        t7: { exit: t7.exit, success: t7.success, ms: t7.ms, apiMessageId: t7.apiMessageId },
        counts,
        bDetailContamination: counts ? counts[MARKERS.b.details[0]] : null,
        bTitleCount: counts ? counts[MARKERS.b.title] : null,
        restarts: P.restarts
      }
      if (!main) {
        t.status = 'partial'
        t.reasons.push('no main capture for the post-compaction turn')
      } else if (compact.compEventsAfter < 1) {
        t.status = 'partial'
        t.reasons.push('compaction did not fire (no probe compaction event)')
      } else {
        t.status = 'done'
        if (summaryPoll.outcome === 'failed') t.reasons.push(`native summary row failed before completion (status=${summaryPoll.lastStatus}); summary not completed before restart`)
        if (summaryPoll.outcome === 'deadline' || summaryPoll.outcome === 'no-row') t.reasons.push(`summary completion poll ended without a completed summary (${summaryPoll.outcome}, wallMs=${summaryPoll.wallMs})`)
        if ((counts?.[MARKERS.b.details[0]] ?? 0) > 0) {
          t.reasons.push(`B detail resurrected via the native summary (count=${counts[MARKERS.b.details[0]]}); filtering not proven for summary mode`)
        }
        if (summaryPresent === false) t.reasons.push('summary message id not found in the post-compaction request')
      }
      t.window = describeWindow(cap1.captured.slice(start))
    } catch (err) {
      t.status = 'blocked'
      t.reasons.push(`harness error: ${err.message}`)
    }
  }
}

// ============================ D17 ============================================
// Cross-session sentinel: session X carries SENTINEL; the arm P request must
// contain zero sentinel markers. The sentinel session's own request must
// carry it (the marker was exercised).
{
  if (!laneOpen) { skip('D17', 'lane stopped at D01') }
  else {
    const t = { id: 'D17', status: 'partial', reasons: [] }
    results.D17 = t
    try {
      const startX = cap1.captured.length
      const tx = await runTurn({ project: P, sessionId: sidX, message: `Bench D X: reply with exactly one word: pong. ${SENTINEL}` })
      const xMain = findTurnMain(cap1.captured.slice(startX), SENTINEL)
      const xSelf = xMain ? countOccurrences(JSON.stringify(xMain.parsed), SENTINEL) : 0
      const startP = cap1.captured.length
      // Pre-assign T8's prompt id and restart so the binding can map the
      // current message if the host honours the explicit prompt id.
      ownedIds.set(promptIdFor(8), PATH_A)
      await restartWithBinding(P)
      const t8 = await runTurn({ project: P, sessionId: sidP, message: turnText(8, 'P1', [MARKERS.a.title]), promptId: promptIdFor(8) })
      for (const r of sessionRows(readDb(P.dbPath), sidP)) {
        if (!ownedIds.has(r.id)) ownedIds.set(r.id, PATH_A)
      }
      const pMain = findTurnMain(cap1.captured.slice(startP), turnText(8, 'P1', [MARKERS.a.title]))
      const pSentinel = pMain ? countOccurrences(JSON.stringify(pMain.parsed), SENTINEL) : null
      const bypassLines = edgeforgeLines(P, 0).filter((l) => l.line.includes('unmapped-id'))
      t.numbers = {
        tx: { exit: tx.exit, success: tx.success, ms: tx.ms },
        xSelfCarries: xSelf,
        t8: { exit: t8.exit, success: t8.success, ms: t8.ms },
        pSentinelCount: pSentinel,
        zeroCrossSession: pSentinel === 0,
        unmappedIdBypassLines: bypassLines.length
      }
      if (xSelf >= 1 && pSentinel === 0 && t8.success) t.status = 'done'
      else {
        t.status = 'partial'
        t.reasons.push(`cross-session check incomplete (xSelf=${xSelf} pSentinel=${pSentinel} t8Success=${t8.success})`)
      }
      t.windowX = describeWindow(cap1.captured.slice(startX))
      t.windowP = describeWindow(cap1.captured.slice(startP))
    } catch (err) {
      t.status = 'blocked'
      t.reasons.push(`harness error: ${err.message}`)
    }
  }
}

// ============================ Final evaluation (D re-grade lane) =============
// D02 and D13 are evaluated HERE, before D18, because their verdicts depend on
// the complete post-restart picture:
// - D02: the id union must span ALL post-restart context events. T4's
//   projected view lacks path-B ids (u1/a1), but later native-view events
//   carry them; the T4-only comparison undercounts. Interim numbers stay in
//   D02.numbers.interim; the final union goes in D02.numbers.final.
// - D13: gates on D02's FINAL status; the T4 window is bounded
//   [windowStart, windowEnd] because later turns (T8) carry T4's text in
//   history and an unbounded search would pick the wrong capture.
{
  // ---- D02 final verdict ----
  const d02 = results.D02
  if (laneOpen && d02 && d02.status !== 'blocked' && Array.isArray(d02.preProbeIds)) {
    const postEvents = probeEvents(P, 'context', sidP).filter((e) => Date.parse(e.at) >= (d02.restartAt ?? 0) - 1000)
    const postIds = [...new Set(postEvents.flatMap((e) => (e.messages ?? []).map((m) => m.id)).filter(Boolean))]
    const postDbIds = sessionRows(readDb(P.dbPath), sidP).map((r) => r.id)
    const missingFromProbe = d02.preProbeIds.filter((id) => !postIds.includes(id))
    const missingFromDb = d02.preDbIds.filter((id) => !postDbIds.includes(id))
    const t4Success = d02.numbers?.t4?.success === true
    const stable = t4Success && missingFromProbe.length === 0 && missingFromDb.length === 0
    d02.numbers.final = {
      postRestartEvents: postEvents.length,
      postProbeIds: postIds.length, postDbIds: postDbIds.length,
      missingFromProbe: missingFromProbe.length, missingFromDb: missingFromDb.length,
      missingProbeIds: missingFromProbe, missingDbIds: missingFromDb
    }
    if (stable) {
      d02.reasons = d02.reasons.filter((r) => !r.startsWith('[mid-run]'))
      d02.reasons.push('[final] ids stable across restart: union over ALL post-restart context events covers every pre-restart id')
    } else {
      d02.reasons.push(`[final] ids not stable across restart (missingProbe=${missingFromProbe.length} missingDb=${missingFromDb.length} t4Success=${t4Success})`)
    }
    d02.status = stable ? 'done' : 'partial'
  }

  // ---- D13 final verdict ----
  const d02Status = results.D02?.status
  if (!laneOpen) {
    skip('D13', 'lane stopped at D01 (mutable request surface absent)')
  } else if (d02Status !== 'done') {
    skip('D13', `D02 not done at final evaluation (status=${d02Status ?? 'absent'})`)
  } else {
    const t = { id: 'D13', status: 'partial', reasons: [] }
    results.D13 = t
    try {
      const window = cap1.captured.slice(t_windowStart(), t_windowEnd())
      const main = findTurnMain(window, turnText(4, 'P1', [MARKERS.a.title]))
      if (!main) {
        t.status = 'blocked'
        t.reasons.push('no main capture for the T4 apply turn in its window')
      } else {
        const sys = systemText(main.parsed)
        const nonSys = (main.parsed.messages ?? []).filter((m) => m && m.role !== 'system')
        const nonSysText = nonSys.map(textOf).join('\n')
        const counts = {}
        for (const marker of MARKERS.allow) {
          counts[marker] = {
            system: countOccurrences(sys, marker),
            nonSystem: countOccurrences(nonSysText, marker),
            total: countOccurrences(sys, marker) + countOccurrences(nonSysText, marker)
          }
        }
        const allText = (main.parsed.messages ?? []).map(textOf).join('\n')
        // [CMP map] is emitted as a role-system message (project.mjs), so the
        // applied-check must search all message text, not just non-system.
        const mapPresent = countOccurrences(allText, '[CMP map]') >= 1
        const mapLine = mapPresent
          ? allText.slice(allText.indexOf('[CMP map]'), allText.indexOf('[CMP map]') + 120)
          : null
        const applied = mapPresent
        const aPresent = counts[MARKERS.a.title].nonSystem >= 1
          || counts[MARKERS.a.details[0]].nonSystem >= 1
          || counts[MARKERS.a.details[1]].nonSystem >= 1
        const bDetailAbsent = counts[MARKERS.b.details[0]].total === 0 && counts[MARKERS.b.details[1]].total === 0
        const t4Start = results.D02?.t4StartAt ?? 0
        const t4End = results.D02?.t4EndAt ?? Date.now()
        const bypassLines = edgeforgeLines(P, t4Start)
          .filter((l) => l.line.includes('bypassed') && Date.parse(l.at) <= t4End)
        t.wire = {
          systemChars: sys.length, nonSystemMessages: nonSys.length,
          roles: nonSys.map((m) => m.role ?? null),
          mapPresent, mapLine, counts
        }
        t.projection = { applied, aPresent, bDetailAbsent, bTitleNonSystem: counts[MARKERS.b.title].nonSystem }
        if (applied) {
          t.status = aPresent && bDetailAbsent ? 'done' : 'partial'
          if (!aPresent) t.reasons.push('projection applied but no A marker in non-system messages')
          if (!bDetailAbsent) t.reasons.push('projection applied but a B detail is present')
        } else {
          t.status = 'bypassed'
          t.reasons.push(`projection did not apply at the provider boundary; bypass lines: ${JSON.stringify(bypassLines.slice(-4))}`)
        }
      }
    } catch (err) {
      t.status = 'blocked'
      t.reasons.push(`harness error: ${err.message}`)
    }
  }
}

// ============================ D18 ============================================
// GO or notes-only. GO requires: D01 mutable surface proven, D02 ids stable,
// D13 projection applied with A present and B detail absent, D14 no drift,
// D15 groups intact (or absence recorded), D16 summary retention measured,
// D17 zero cross-session markers. Anything else is notes-only with the
// failure evidence linked (design R5).
{
  const done = (card) => results[card]?.status === 'done'
  const gates = {
    d01: results.D01?.status === 'done',
    d02: done('D02'),
    d13: results.D13?.status === 'done',
    d14: done('D14'),
    d15: done('D15'),
    d16: done('D16'),
    d17: done('D17')
  }
  // D re-grade lane decision: d15/d16 join the blocking filter — GO requires
  // every gate (design comment above); previously they were recorded but not
  // blocking.
  const blocking = ['d01', 'd02', 'd13', 'd14', 'd15', 'd16', 'd17'].filter((k) => !gates[k])
  const decision = blocking.length === 0 ? 'GO' : 'notes-only'
  const reasons = []
  for (const card of ['D01', 'D02', 'D13', 'D14', 'D15', 'D16', 'D17']) {
    const r = results[card]
    if (r && r.status !== 'done') reasons.push(`${card} (${r.status}): ${(r.reasons ?? []).join('; ') || 'no reason recorded'}`)
  }
  results.D18 = { id: 'D18', decision, gates, blocking, reasons, blockingFilter: ['d01', 'd02', 'd13', 'd14', 'd15', 'd16', 'd17'] }
}

// ---- teardown ----------------------------------------------------------------
for (const project of [P, C]) {
  if (project.serve && project.serve.alive) await killTree(project.serve.child.pid)
}
cap1.server.close()
cap2.server.close()

const dumpDir = join(tmpdir(), 'ef-hooks-replays')
await mkdir(dumpDir, { recursive: true })
const dumpName = `${Date.now()}.json`
writeFileSync(join(dumpDir, dumpName), JSON.stringify({ startedAt, headCommit, pluginDigests, results }, null, 2))

console.log(`# D-runtime lane — HEAD ${headCommit ?? 'unknown'} @ ${startedAt}`)
console.log(`plugin digests: ${JSON.stringify(Object.fromEntries(Object.entries(pluginDigests).map(([k, v]) => [k, v.slice(0, 16)])))}`)
for (const [card, r] of Object.entries(results)) {
  console.log(`${card}: ${r.status ?? r.decision}${r.reasons?.length ? ` — ${r.reasons.join('; ')}` : ''}`)
}
console.log(`EVIDENCE ${JSON.stringify(results)}`)
console.log(`dump: ${join(dumpDir, dumpName)}`)