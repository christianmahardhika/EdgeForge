// bench/run-native.mjs
// Native differential runtime lane — cards B09..B16 (docs/tasks/B-native-differential.md).
//
// Arm N: stock OpenCode runtime (no EdgeForge plugin). Arm L: frozen v0.2 plugin
// extracted from git commit 5905977 (`git show 5905977:index.mjs|cli.mjs|package.json`;
// NOT current HEAD — HEAD carries the repaired plugin with different compaction behaviour).
//
// Wire chain: opencode serve -> capture proxy (raw request bodies, layer 1) ->
// bench observer (bench/observe.mjs, literal per spec) -> capture proxy (layer 2) ->
// http://127.0.0.1:8080/v1 (strata-local). The observer records digests/markers/usage
// only; the capture layers preserve raw bodies for B09/B12/B13/B16 analysis.
//
// Turn topology (deviation, recorded): the lane's natural driver is
// `opencode run --standalone`, but on this host the standalone client stalls after
// "cli starting" — the serve child reaches LISTENING within ~60s yet the parent never
// connects (probe-inspect2/3 netstat); exp1-exp5 ruled out config delta, autoupdate/
// models-fetch knobs, mcp and DB state; a manual `serve --hostname 127.0.0.1 --port <p>`
// boots ready in ~1s. Turns are therefore driven through the v2 HTTP API against one
// long-lived serve per project (fresh DB, Basic auth): POST /api/session (create or
// resume) -> POST /api/session/:id/prompt -> completion verified read-only from the
// arm DB (assistant message with usage). Manual compaction uses the real
// POST /api/session/:id/compact endpoint (no compaction CLI flags exist at all).
//
// Routing strategy B (validated in smoke1/smoke2/diag, re-validated over HTTP): the
// project config mirrors the global `strata` provider as `strataobs` with baseURL
// pointing at the capture proxy, and the session model ref is strataobs/<bare>#low,
// routing every model call through the observer.
//
// Owns: bench/run-native.mjs, bench/probe.mjs, bench/out/native.md.
// Does not edit: index.mjs, cli.mjs, storage.mjs, cmp.test.mjs, package.json, SPEC.md.
// No git commit. Zero dependencies. ESM. Node >= 22.
import { createHash } from 'node:crypto'
import { createServer, request as httpRequest } from 'node:http'
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { execFile, execFileSync, spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { createObserver, normalizeRequest } from './observe.mjs'

const benchDir = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(benchDir, '..')
const FROZEN_COMMIT = '5905977'
const HOST_CMD = process.env.HOST_CMD ?? 'opencode.cmd'
const MODEL_BARE = 'openrouter/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free'
const OBS_PROVIDER = 'strataobs'
const OBS_MODEL = `${OBS_PROVIDER}/${MODEL_BARE}#low`
const UPSTREAM = { url: 'http://127.0.0.1:8080/v1', apiKey: 'strata-local' }
const GLOBAL_CONFIG = join(process.env.USERPROFILE, '.config', 'opencode', 'opencode.json')
const MARKERS = JSON.parse(await readFile(join(benchDir, 'fixtures', 'markers.json'), 'utf8'))
// Spec dispatch range is 10-120s per turn. HTTP-driven turns complete in ~20s (serve
// boots ready in ~1s), so the cut sits at the spec ceiling — no timeout deviation.
// Override with NATIVE_TIMEOUT_MS.
const TIMEOUT_MS = Number(process.env.NATIVE_TIMEOUT_MS ?? 120000)
// Optional full config isolation (XDG_CONFIG_HOME -> empty dir). Set by main() per exp4.
const XDG_ISOLATION = process.env.NATIVE_XDG === '1'

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')
const stripBom = (text) => text.replace(/^\uFEFF/, '')
const nowIso = () => new Date().toISOString()
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const q = (s) => {
  if (typeof s !== 'string' || s.includes('"')) throw new Error('cmdline argument must be a string without double quotes')
  return `"${s}"`
}
// Node 26 rejects array-form spawn of .cmd shims (EINVAL -4071): spawn through the
// shell with self-quoted arguments; tree-kill via taskkill /T /F.
const killTree = (pid) => new Promise((resolve) => execFile('taskkill.exe', ['/PID', String(pid), '/T', '/F'], () => resolve()))
function countOccurrences(text, needle) {
  let count = 0
  let index = text.indexOf(needle)
  while (index !== -1) { count += 1; index = text.indexOf(needle, index + needle.length) }
  return count
}

// Raw-body capture layer. `parsed` keeps the JSON body for analysis; digests make the
// three layers (cap1 -> observer -> cap2) comparable for the B16 equivalence gate.
function startCapture(targetPort) {
  const captured = []
  const server = createServer((req, res) => {
    const chunks = []
    req.on('data', chunk => chunks.push(chunk))
    req.on('error', () => { if (!res.headersSent) res.writeHead(400); res.end() })
    req.on('end', () => {
      const raw = Buffer.concat(chunks)
      let parsed = null
      try { parsed = JSON.parse(raw.toString('utf8')) } catch { /* non-JSON: still relayed */ }
      captured.push({ path: req.url, bytes: raw.length, digest: sha256(raw), at: Date.now(), parsed })
      const headers = { ...req.headers }
      delete headers.connection
      delete headers['keep-alive']
      const up = request_up(targetPort, req, headers, res)
      up.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end() })
      up.end(raw)
    })
  })
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => resolve({ server, captured, port: server.address().port }))
  })
}
function request_up(targetPort, req, headers, res) {
  return httpRequest({ host: '127.0.0.1', port: targetPort, path: req.url, method: req.method, headers }, (ures) => {
    res.writeHead(ures.statusCode ?? 502, ures.headers)
    ures.pipe(res)
  })
}

// ---- serve management (HTTP turn topology) ------------------------------------
// One long-lived `serve` per project: fresh OPENCODE_DB per arm (from project.env),
// unique Basic-auth password, ready poll on /api/info (<= 60s; observed ~1s).
const serveAuth = (password) => 'Basic ' + Buffer.from(`opencode:${password}`).toString('base64')

async function ensureServe(project) {
  if (project.serve && project.serve.alive) return project.serve
  const port = 4600 + Math.floor(Math.random() * 300)
  const password = `bench-${Math.random().toString(36).slice(2, 12)}`
  const cmdLine = [HOST_CMD, 'serve', '--hostname', '127.0.0.1', '--port', String(port)].map(q).join(' ')
  const child = spawn(cmdLine, { cwd: project.dir, shell: true, env: { ...process.env, ...project.env, OPENCODE_SERVER_PASSWORD: password } })
  let out = ''
  child.stdout.on('data', (d) => { out += d; if (out.length > 4000) out = out.slice(-4000) })
  child.stderr.on('data', (d) => { out += d; if (out.length > 4000) out = out.slice(-4000) })
  const serve = { child, port, password, alive: true, out: () => out }
  child.on('exit', () => { serve.alive = false })
  const auth = serveAuth(password)
  const deadline = Date.now() + 60000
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
  if (!ready) throw new Error(`serve not ready within 60s (port ${port}); tail: ${out.slice(-300)}`)
  project.serve = serve
  return serve
}

async function restartServe(project) {
  if (project.serve && project.serve.alive) {
    await killTree(project.serve.child.pid)
    project.serve = null
  }
  return ensureServe(project)
}

function serveApi(project, method, path, body) {
  const serve = project.serve
  if (!serve) throw new Error('serveApi called without ensureServe')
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

// Create-or-resume a session in the project (model ref = strataobs mirror, variant low).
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
      id: sessionId, title: 'bench session',
      model: { providerID: OBS_PROVIDER, id: MODEL_BARE, variant: 'low' },
      location: { directory: project.dir }
    })
  }
  return { created: created.status === 200, status: created.status, body: created.body.slice(0, 200) }
}

// One turn over the HTTP API. Completion signal: an assistant message with usage
// persisted in the arm DB (read-only poll every 2.5s). On timeout the session is
// interrupted (best effort) so a retry starts clean. Return shape kept compatible
// with the earlier standalone design: { exit, ms, timedOut, stdout, stderr, messageIds }.
async function runTurn({ project, sessionId, message, timeoutMs = TIMEOUT_MS }) {
  const t0 = Date.now()
  const rec = {
    exit: 1, ms: 0, timedOut: false, stdout: '', stderr: '',
    messageIds: [], apiIds: [], sessionId, success: false,
    promptStatus: null, completionMs: null, servePort: null, sessionStatus: null, at: nowIso()
  }
  try {
    const serve = await ensureServe(project)
    rec.servePort = serve.port
    const session = await ensureSession(project, sessionId)
    rec.sessionStatus = session.status
    if (!session.created) {
      rec.stderr = `session ${session.status}: ${session.body ?? ''}`
      rec.ms = Date.now() - t0
      return finalize(rec, t0)
    }
    const prompt = await serveApi(project, 'POST', `/api/session/${encodeURIComponent(sessionId)}/prompt`, { text: message })
    rec.promptStatus = prompt.status
    if (prompt.status !== 200) {
      rec.stderr = `prompt ${prompt.status}: ${prompt.body.slice(0, 300)}`
      rec.ms = Date.now() - t0
      return finalize(rec, t0)
    }
    try { rec.apiIds = [JSON.parse(prompt.body)?.data?.id].filter(Boolean).map(String) } catch { /* no id parsed */ }
    let db = null
    try { db = new DatabaseSync(project.dbPath, { readOnly: true }) } catch (err) { rec.stderr = `db open: ${err.message}`; rec.ms = Date.now() - t0; return finalize(rec, t0) }
    const deadline = t0 + timeoutMs
    let done = false
    while (Date.now() < deadline) {
      await sleep(2500)
      try {
        const rows = db.prepare('SELECT id, type, data FROM session_message WHERE session_id = ? ORDER BY rowid').all(sessionId)
        const assistants = rows.filter((r) => r.type === 'assistant')
        if (assistants.length > 0) {
          let last = null
          try { last = JSON.parse(String(assistants[assistants.length - 1].data ?? '{}')) } catch { /* ignore */ }
          const tok = last?.tokens ?? last?.usage ?? null
          const sum = tok ? Number(tok.input ?? 0) + Number(tok.output ?? 0) + Number(tok.reasoning ?? 0) : 0
          if (sum > 0) {
            done = true
            rec.completionMs = Date.now() - t0
            rec.messageIds = [...new Set(rows.map((r) => String(r.id)))]
            break
          }
        }
      } catch (err) { rec.stderr += ` dbpoll: ${err.message}` }
    }
    db.close()
    if (!done) {
      rec.timedOut = true
      try { await serveApi(project, 'POST', `/api/session/${encodeURIComponent(sessionId)}/interrupt`, {}) } catch { /* best effort */ }
    }
    rec.exit = done ? 0 : 124
    rec.success = done
    rec.ms = Date.now() - t0
  } catch (err) {
    rec.stderr += ` harness: ${String(err && err.message)}`
    rec.ms = Date.now() - t0
  }
  return finalize(rec, t0)
}

function finalize(rec, t0) {
  if (!rec.ms) rec.ms = Date.now() - t0
  rec.at = nowIso()
  // Best-effort per-attempt dump (raw serve output stays out of native.md).
  try {
    const dumpDir = process.env.NATIVE_TURN_DUMP ?? join(tmpdir(), 'ef-native-turns')
    mkdirSync(dumpDir, { recursive: true })
    writeFileSync(join(dumpDir, `${rec.sessionId}-t${Date.now()}.json`), JSON.stringify({
      sessionId: rec.sessionId, exit: rec.exit, ms: rec.ms, timedOut: rec.timedOut, success: rec.success,
      promptStatus: rec.promptStatus, sessionStatus: rec.sessionStatus, servePort: rec.servePort,
      apiIds: rec.apiIds, messageIds: rec.messageIds, completionMs: rec.completionMs,
      at: rec.at, stderr: rec.stderr.slice(-2000)
    }, null, 2))
  } catch { /* best effort */ }
  return rec
}

// Retry once on transient failure (timeout, non-success, or no persisted message ids).
// Both attempts are recorded; the best attempt is returned.
async function runTurnWithRetry(opts) {
  const score = (r) => (r.success ? 1 : 0) + (r.messageIds.length > 0 ? 2 : 0)
  const first = await runTurn(opts)
  const attempts = [{ ...first, attempt: 1 }]
  if (!first.success || first.messageIds.length === 0) {
    const second = await runTurn({ ...opts, sessionId: `${opts.sessionId}-r2` })
    attempts.push({ ...second, attempt: 2 })
  }
  const best = attempts.reduce((a, b) => (score(b) > score(a) ? b : a))
  return { ...best, attempts }
}
// Frozen v0.2 extraction pinned at FROZEN_COMMIT (not HEAD). Files are persisted to
// the temp dir so the file:// package entry resolves (an empty dir is silently
// skipped by the host loader — verified via host log absence).
async function extractFrozen(dir) {
  const files = {}
  for (const name of ['index.mjs', 'cli.mjs', 'package.json']) {
    const text = execFileSync('git.exe', ['show', `${FROZEN_COMMIT}:${name}`], {
      cwd: repoRoot, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024
    })
    files[name] = text
    await writeFile(join(dir, name), text)
  }
  return { dir, files, digest: {
    'index.mjs': sha256(Buffer.from(files['index.mjs'])),
    'cli.mjs': sha256(Buffer.from(files['cli.mjs'])),
    'package.json': sha256(Buffer.from(files['package.json']))
  } }
}

// bench/probe.mjs is copied into a throwaway package dir per project (the repo root
// package.json is the EdgeForge plugin itself, so the probe needs its own package).
async function makeProbePackage(dir, outFile) {
  const pkgDir = join(dir, 'probe-pkg')
  await mkdir(pkgDir, { recursive: true })
  await copyFile(join(benchDir, 'probe.mjs'), join(pkgDir, 'probe.mjs'))
  await writeFile(join(pkgDir, 'package.json'), JSON.stringify({
    name: 'bench-probe', version: '0.0.0', private: true, type: 'module', exports: './probe.mjs'
  }, null, 2))
  return pkgDir
}

// Temp project under the OS temp dir (never in the repo). Fresh OPENCODE_DB per arm.
// Plugin symmetry: explicit arrays in both arms — N gets [omniroute-v2?, probe],
// L gets [omniroute-v2?, frozen v0.2, probe].
async function makeProject({ arm, capPort, limit = null, buffer = 16384, withFrozen = false, frozenDir = null, xdgHome = null }) {
  const dir = await mkdtemp(join(tmpdir(), `ef-native-${arm}-`))
  const globalCfg = JSON.parse(stripBom(await readFile(GLOBAL_CONFIG, 'utf8')))
  const strata = globalCfg.providers.strata
  const omni = (globalCfg.plugins ?? []).find((p) => typeof p.package === 'string' && p.package.includes('omniroute'))
  const provider = structuredClone(strata)
  provider.name = 'Strata observed'
  provider.settings = { ...provider.settings, baseURL: `http://127.0.0.1:${capPort}/v1` }
  if (limit) {
    for (const model of Object.values(provider.models ?? {})) {
      model.limit = { ...(model.limit ?? {}), ...limit }
    }
  }
  const cfg = { providers: { [OBS_PROVIDER]: provider }, model: OBS_MODEL, compaction: { auto: true, buffer } }
  const plugins = []
  if (omni) plugins.push({ package: omni.package, options: omni.options })
  if (withFrozen) plugins.push({ package: fileUrl(frozenDir) })
  const probeOutFile = join(dir, 'probe.jsonl')
  const probePkg = await makeProbePackage(dir, probeOutFile)
  plugins.push({ package: fileUrl(probePkg), options: { outFile: probeOutFile } })
  cfg.plugins = plugins
  await writeFile(join(dir, 'opencode.json'), JSON.stringify(cfg, null, 2))
  const env = {
    OPENCODE_DB: join(dir, 'bench.db'),
    OPENCODE_DISABLE_AUTOUPDATE: '1',
    OPENCODE_DISABLE_MODELS_FETCH: '1'
  }
  if (xdgHome) env.XDG_CONFIG_HOME = xdgHome
  return { dir, cfg, env, probeOutFile, serve: null, dbPath: env.OPENCODE_DB }
}

// Read-only SQLite view of an arm's DB (session_v2/session_message/session_part).
function readDb(dbPath) {
  const out = { path: dbPath, exists: existsSync(dbPath), tables: [], sessions: [], messages: [], parts: [], error: null }
  if (!out.exists) return out
  try {
    const db = new DatabaseSync(dbPath, { readOnly: true })
    out.tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name)
    const sessionTable = out.tables.includes('session_v2') ? 'session_v2'
      : out.tables.includes('session') ? 'session' : null
    if (sessionTable) out.sessions = db.prepare(`SELECT * FROM ${sessionTable}`).all()
    if (out.tables.includes('session_message')) out.messages = db.prepare('SELECT * FROM session_message').all()
    if (out.tables.includes('session_part')) out.parts = db.prepare('SELECT * FROM session_part').all()
    db.close()
  } catch (err) { out.error = String(err && err.message) }
  return out
}

// Evidence discipline: bench/out/native.md carries markers, ids, counts, digests,
// usage and paraphrases only — never raw prompt bodies.
const evidencePath = join(benchDir, 'out', 'native.md')
async function writeEvidenceHeader(lines) {
  await mkdir(join(benchDir, 'out'), { recursive: true })
  await writeFile(evidencePath, lines.join('\n') + '\n')
}
function appendEvidence(lines) {
  appendFileSync(evidencePath, '\n' + lines.join('\n') + '\n')
}
// ---- analysis helpers -------------------------------------------------------
function textOf(message) {
  if (!message) return ''
  if (typeof message.content === 'string') return message.content
  if (Array.isArray(message.content)) {
    return message.content.map(part => (part && typeof part.text === 'string') ? part.text : '').join('\n')
  }
  return ''
}
function systemText(parsed) {
  const sys = (parsed?.messages ?? []).find(m => m && m.role === 'system')
  return textOf(sys)
}
function userTexts(parsed) {
  return (parsed?.messages ?? []).filter(m => m && m.role === 'user').map(textOf)
}
// The "main" request of a turn is the largest chat-completions request carrying the
// current user prompt (identified by its marker needle). Title requests also embed the
// user message (hence the needle) but are far smaller, so the largest needle hit wins.
function findTurnMain(capturedWindow, needle) {
  const candidates = capturedWindow.filter(c => c.parsed && Array.isArray(c.parsed.messages) && c.parsed.model)
  if (candidates.length === 0) return null
  if (needle) {
    const hits = candidates.filter(c => userTexts(c.parsed).some(t => t.includes(needle)))
    if (hits.length > 0) return hits.reduce((a, b) => (b.bytes > a.bytes ? b : a))
  }
  return candidates.reduce((a, b) => (b.bytes > a.bytes ? b : a))
}
function notePathFor(dir, sessionId) {
  const suffix = sha256(Buffer.from(String(sessionId))).slice(0, 16)
  return join(dir, '.opencode', 'cmp', 'sessions', `session-${sessionId}-${suffix}.md`)
}
function readProbe(path) {
  if (!existsSync(path)) return []
  try {
    return readFileSync(path, 'utf8').split('\n').filter(Boolean).map(line => {
      try { return JSON.parse(line) } catch { return null }
    }).filter(Boolean)
  } catch { return [] }
}
function turnFact(turn) {
  return `turn exit=${turn.exit} wall=${turn.ms}ms timedOut=${turn.timedOut} attempts=${turn.attempts.length}`
}
// Evidence-safe capture composition: bytes, digest prefix, message count (no raw bodies).
function captureComposition(window) {
  return window.map(c => ({ bytes: c.bytes, digest16: c.digest.slice(0, 16), messages: Array.isArray(c.parsed?.messages) ? c.parsed.messages.length : null }))
}
// Probe events for one session id (compaction ownership signals; probe.jsonl is
// append-only across turns, so filtering by session id keeps windows clean).
function probeEventsForSession(project, sessionId, kind) {
  return readProbe(project.probeOutFile).filter(e => e.kind === kind && e.sessionID === sessionId)
}
// Did the host log record loading the frozen plugin? The host log is shared across
// runs, but the mkdtemp base name is unique per run, so a match is attributable.
// null = log unreadable; true/false = observed / not observed. Log flush can lag
// serve readiness by a couple of seconds, hence the retry wrapper below.
function frozenLoadedInHostLog(frozenDir) {
  const base = frozenDir.split(/[\\/]/).pop()
  const home = process.env.USERPROFILE ?? process.env.HOME ?? ''
  const logPath = join(home, '.local', 'share', 'opencode', 'log', 'opencode.log')
  try {
    if (!existsSync(logPath)) return null
    const size = statSync(logPath).size
    const text = readFileSync(logPath, 'utf8')
    const tail = text.slice(Math.max(0, size - 8 * 1024 * 1024))
    const hits = tail.split('\n').filter(l => l.includes(base) && l.includes('loading plugin'))
    return hits.length > 0
  } catch { return null }
}
// Bounded retry: host log flush can lag serve readiness; never report false before
// exhausting the attempts.
async function frozenLoadedWithRetry(frozenDir, attempts = 5) {
  let last = null
  for (let i = 0; i < attempts; i++) {
    last = frozenLoadedInHostLog(frozenDir)
    if (last === true) return true
    await sleep(1500)
  }
  return last
}

// ---- B09: capture N on a short task ----------------------------------------
async function cardB09(ctx) {
  const project = ctx.projects.N
  const sessionId = `ses_b09_${Date.now() % 1000000}`
  const message = `Bench B09: reply with exactly one word: pong. Note the marker once: ${MARKERS.b.title}`
  const startIdx = ctx.cap1.captured.length
  const turn = await runTurnWithRetry({ project, sessionId, message })
  const window = ctx.cap1.captured.slice(startIdx)
  const main = findTurnMain(window, MARKERS.b.title)
  if (!main) {
    return { id: 'B09', status: 'blocked', mechanism: 'no main chat request captured in the turn window', findings: [turnFact(turn), `captures during turn=${window.length}`, `stderr: ${turn.stderr.slice(0, 200)}`], numbers: { attempts: turn.attempts.length, wallMs: turn.ms, captures: window.length } }
  }
  const sys = systemText(main.parsed)
  const markerInUser = countOccurrences(userTexts(main.parsed).join('\n'), MARKERS.b.title)
  const pluginMarkers = {}
  for (const marker of MARKERS.allow) {
    const count = countOccurrences(sys, marker)
    if (count > 0) pluginMarkers[marker] = count
  }
  const edgeforge = countOccurrences(JSON.stringify(main.parsed.messages), '[edgeforge]')
  const usage = ctx.observerFor(main.digest)?.usage ?? null
  ctx.b09Main = { project, sessionId, turn, main, sysLen: sys.length, usage }
  ctx.turns.push({ arm: 'N', sessionId, turn, project })
  const ok = turn.exit === 0 && !turn.timedOut
  return {
    id: 'B09',
    status: ok ? 'done' : 'partial',
    mechanism: 'stock arm N, one HTTP-driven turn (serve + POST /prompt); marker needle in user message identifies the main request against the allowlist fixture',
    findings: [
      turnFact(turn),
      `one current prompt: user messages in main request=${userTexts(main.parsed).length}, marker occurrences in user text=${markerInUser} (expected 1)`,
      `zero plugin markers: allowlisted markers present in system=${Object.keys(pluginMarkers).length}, '[edgeforge]' occurrences in messages=${edgeforge} (expected 0)`,
      `usage: input=${usage?.inputTokens ?? null} output=${usage?.outputTokens ?? null}; request bytes=${main.bytes} digest=${main.digest.slice(0, 16)}`,
      `captures during turn=${window.length} (title + main expected)`
    ],
    numbers: { wallMs: turn.ms, exit: turn.exit, attempts: turn.attempts.length, userMessages: userTexts(main.parsed).length, markerInUser, pluginMarkerKinds: Object.keys(pluginMarkers).length, edgeforge, usage, requestBytes: main.bytes, captures: window.length }
  }
}

// ---- B10: trigger N manual compaction --------------------------------------
// Manual compaction via the real v2 endpoint POST /api/session/:id/compact (no
// compaction CLI flags exist). Completion of the compaction is read from the arm DB
// (session_v2.time_compacting). If the endpoint does not compact, the card falls back
// to an auto-threshold crossing on a lowered-limit project and records the substitution.
async function cardB10(ctx) {
  if (!ctx.b09Main) {
    return { id: 'B10', status: 'blocked', mechanism: 'depends on B09 capture', findings: [], numbers: {} }
  }
  const { project, sessionId } = ctx.b09Main
  const startIdx = ctx.cap1.captured.length
  const compT = Date.now()
  let comp = { status: 0, body: '' }
  try { comp = await serveApi(project, 'POST', `/api/session/${encodeURIComponent(sessionId)}/compact`, {}) } catch (err) { comp = { status: 0, body: String(err && err.message) } }
  const compMs = Date.now() - compT
  let compacting = null
  const deadline = Date.now() + 90000
  while (Date.now() < deadline) {
    await sleep(2000)
    const probeDb = readDb(project.dbPath)
    const probeRow = probeDb.sessions.find(s => String(s.id) === sessionId) ?? null
    compacting = probeRow ? probeRow.time_compacting ?? null : null
    // Exit early on either signal: time_compacting or a probe compaction hook event.
    if (compacting != null) break
    if (probeEventsForSession(project, sessionId, 'compaction').length > 0) break
  }
  const window = ctx.cap1.captured.slice(startIdx)
  const db = readDb(project.dbPath)
  const row = db.sessions.find(s => String(s.id) === sessionId) ?? null
  if (row && row.time_compacting != null) compacting = row.time_compacting
  // time_compacting proved unreliable (endpoint returns 200 without setting it);
  // probe compaction hook events for the session are the co-signal.
  const compEvents = probeEventsForSession(project, sessionId, 'compaction')
  if (compacting != null || compEvents.length > 0) {
    const summary = describeCompactionSummary(db, sessionId)
    return {
      id: 'B10', status: 'done',
      mechanism: 'manual compaction via POST /api/session/:id/compact (the real v2 endpoint; no compaction CLI flags exist); compaction-path execution evidenced by time_compacting and/or probe compaction hook events',
      findings: [
        `compact endpoint status=${comp.status} wall=${compMs}ms; time_compacting set=${compacting != null}; probe compaction events for session=${compEvents.length} (hasResult at hook=${JSON.stringify(compEvents.map(e => e.hasResult))})`,
        `captures during window=${window.length}; composition=${JSON.stringify(captureComposition(window))}`,
        `summary (paraphrase/shape): ${summary}`,
        `retained facts: message rows for session=${db.messages.filter(m => String(m.session_id ?? m.sessionId ?? '') === sessionId).length}`
      ],
      numbers: { compactStatus: comp.status, compactWallMs: compMs, compacting, compEvents: compEvents.length, compHasResult: compEvents.map(e => e.hasResult), captures: window.length, summaryShape: summary }
    }
  }
  // Fallback: auto-threshold crossing on the lowered-limit N project.
  const pt = ctx.b09Main.usage?.inputTokens ?? null
  if (pt == null) {
    return { id: 'B10', status: 'partial', mechanism: 'compact endpoint did not compact; fallback needs B09 usage (missing)', findings: [`compact status=${comp.status} wall=${compMs}ms; time_compacting=${compacting}`], numbers: { compactStatus: comp.status, compactWallMs: compMs, compacting } }
  }
  const low = await applyLowLimit(ctx, 'Nlow', { context: pt, input: pt, output: 1024 }, 256)
  const sid2 = `ses_b10f_${Date.now() % 1000000}`
  const startIdx2 = ctx.cap1.captured.length
  const turn2 = await runTurnWithRetry({ project: low, sessionId: sid2, message: 'Bench B10 fallback: reply with exactly one word: pong' })
  const window2 = ctx.cap1.captured.slice(startIdx2)
  const db2 = readDb(low.dbPath)
  const row2 = db2.sessions.find(s => String(s.id) === sid2) ?? null
  const compacting2 = row2 ? row2.time_compacting ?? null : null
  const compEvents2 = probeEventsForSession(low, sid2, 'compaction')
  ctx.turns.push({ arm: 'Nlow', sessionId: sid2, turn: turn2, project: low })
  return {
    id: 'B10', status: 'partial',
    mechanism: 'manual /compact endpoint did not compact; auto-threshold proxy on lowered-limit project (recorded substitution)',
    findings: [
      `manual attempt: compact status=${comp.status} wall=${compMs}ms; time_compacting=${compacting}; probe compaction events for session=${compEvents.length}`,
      `auto proxy: ${turnFact(turn2)}; time_compacting=${compacting2 != null}; probe compaction events for session=${compEvents2.length}; captures during turn=${window2.length}; composition=${JSON.stringify(captureComposition(window2))}`,
      `summary (paraphrase/shape): ${describeCompactionSummary(db2, sid2)}`
    ],
    numbers: { manualStatus: comp.status, manualWallMs: compMs, manualCompacting: compacting, manualCompEvents: compEvents.length, proxyWallMs: turn2.ms, proxyExit: turn2.exit, proxyCompacting: compacting2, proxyCompEvents: compEvents2.length, proxyCaptures: window2.length }
  }
}

// Best-effort summary extraction from persisted messages (paraphrase only, no raw body).
function describeCompactionSummary(db, sessionId) {
  try {
    const rows = db.messages.filter(m => String(m.session_id ?? m.sessionId ?? '') === String(sessionId))
    for (const row of rows) {
      let data = null
      try { data = JSON.parse(String(row.data ?? '{}')) } catch { continue }
      const text = typeof data.text === 'string' ? data.text : Array.isArray(data.content) ? data.content.map(c => (c && typeof c.text === 'string') ? c.text : '').join(' ') : ''
      if (/summar|checkpoint|CMP/i.test(text) && text.length > 40) {
        return `len=${text.length} sha256=${sha256(Buffer.from(text)).slice(0, 16)} head="${text.slice(0, 80).replace(/\n/g, ' ')}"`
      }
    }
    return `no summary-like message found among ${rows.length} rows`
  } catch (err) { return `extraction error: ${String(err && err.message)}` }
}

// ---- B11: cross N automatic threshold --------------------------------------
async function cardB11(ctx) {
  const pt = ctx.b09Main?.usage?.inputTokens ?? null
  if (pt == null) {
    return { id: 'B11', status: 'blocked', mechanism: 'B09 usage missing; threshold arithmetic impossible', findings: [], numbers: {} }
  }
  // limit.context lowered from 131072 to the measured prompt size; buffer lowered
  // 16384 -> 256 (spec permits per-project buffer lowering; recorded here).
  const limit = { context: pt, input: pt, output: 1024 }
  const buffer = 256
  const project = await applyLowLimit(ctx, 'Nlow', limit, buffer)
  const sessionId = `ses_b11_${Date.now() % 1000000}`
  const startIdx = ctx.cap1.captured.length
  const turn = await runTurnWithRetry({ project, sessionId, message: 'Bench B11: reply with exactly one word: pong' })
  const window = ctx.cap1.captured.slice(startIdx)
  const db = readDb(project.dbPath)
  const row = db.sessions.find(s => String(s.id) === sessionId) ?? null
  const compacting = row ? row.time_compacting ?? null : null
  const compEvents = probeEventsForSession(project, sessionId, 'compaction')
  // Honest exercise test: a recorded compaction event (time_compacting or a probe
  // compaction hook firing). Capture-count deltas alone are recorded, not claimed.
  const exercised = compacting != null || compEvents.length > 0
  ctx.turns.push({ arm: 'Nlow', sessionId, turn, project })
  return {
    id: 'B11',
    status: exercised ? 'done' : 'partial',
    mechanism: `auto threshold: limit.context=${limit.context} (measured B09 prompt tokens=${pt}), buffer=${buffer} (lowered from 16384, recorded); threshold=context-buffer=${limit.context - buffer}`,
    findings: [
      turnFact(turn),
      `measured prompt tokens=${pt}; threshold=${limit.context - buffer}; prompt exceeds threshold=${pt > limit.context - buffer}`,
      `compaction event: time_compacting=${compacting != null}; probe compaction events for session=${compEvents.length}`,
      `captures during turn=${window.length}; composition=${JSON.stringify(captureComposition(window))}`,
      exercised ? 'actual auto-compaction event observed' : 'not exercised at host level despite threshold arithmetic (recorded for completeness)'
    ],
    numbers: { promptTokens: pt, context: limit.context, buffer, threshold: limit.context - buffer, compacting: compacting != null, compEvents: compEvents.length, captures: window.length, wallMs: turn.ms, exit: turn.exit, attempts: turn.attempts.length }
  }
}

// Rewrite a project's config with a lowered model limit + buffer, then persist it.
// If the project's serve is already running, restart it so the new limits are loaded.
async function applyLowLimit(ctx, armKey, limit, buffer) {
  const project = ctx.projects[armKey]
  project.cfg.compaction.buffer = buffer
  for (const model of Object.values(project.cfg.providers[OBS_PROVIDER].models ?? {})) {
    model.limit = { ...(model.limit ?? {}), ...limit }
  }
  await writeFile(join(project.dir, 'opencode.json'), JSON.stringify(project.cfg, null, 2))
  if (project.serve && project.serve.alive) await restartServe(project)
  return project
}
// ---- B12: capture unchanged L context without note --------------------------
async function cardB12(ctx) {
  const project = ctx.projects.L
  const sessionId = `ses_b12_${Date.now() % 1000000}`
  const message = 'Bench B12: reply with exactly one word: pong'
  const startIdx = ctx.cap1.captured.length
  const turn = await runTurnWithRetry({ project, sessionId, message })
  const window = ctx.cap1.captured.slice(startIdx)
  const main = findTurnMain(window, null)
  if (!main) {
    return { id: 'B12', status: 'blocked', mechanism: 'no main chat request captured in the turn window', findings: [turnFact(turn)], numbers: { attempts: turn.attempts.length } }
  }
  const sys = systemText(main.parsed)
  const nSysLen = ctx.b09Main?.sysLen ?? null
  const edgeforge = countOccurrences(sys, '[edgeforge]')
  const hasSessionLine = sys.includes(`Active session ID: ${sessionId}`)
  const noteExists = existsSync(notePathFor(project.dir, sessionId))
  const frozenLoaded = await frozenLoadedWithRetry(ctx.frozen.dir)
  ctx.b12 = { project, sessionId, turn, main, sysLen: sys.length }
  ctx.turns.push({ arm: 'L', sessionId, turn, project })
  const ok = turn.exit === 0 && !turn.timedOut
  return {
    id: 'B12',
    status: ok ? 'done' : 'partial',
    mechanism: `frozen v0.2 plugin in arm L; host-log load evidence=${frozenLoaded}; no CMP note file present; system text measured against stock arm N (B09)`,
    findings: [
      turnFact(turn),
      `frozen plugin loaded in host log=${frozenLoaded}`,
      `L system text=${sys.length} chars; N system text=${nSysLen ?? 'n/a'}; added=${nSysLen != null ? sys.length - nSysLen : 'n/a'}`,
      `'[edgeforge]' occurrences in system=${edgeforge}; session-ID line present=${hasSessionLine}; note file present=${noteExists} (expected false)`,
      `usage: input=${ctx.observerFor(main.digest)?.usage?.inputTokens ?? null} output=${ctx.observerFor(main.digest)?.usage?.outputTokens ?? null}; request bytes=${main.bytes}`
    ],
    numbers: { wallMs: turn.ms, exit: turn.exit, attempts: turn.attempts.length, lSystemChars: sys.length, nSystemChars: nSysLen, addedChars: nSysLen != null ? sys.length - nSysLen : null, edgeforge, hasSessionLine, noteExists, frozenLoaded }
  }
}

// ---- B13: capture L with the same synthetic note ----------------------------
// Note written at the frozen plugin's path (session-<id>-<sha256:16>.md) before the
// turn; the turn resumes the same session over HTTP (POST /prompt on the existing
// session id), so the note lands in that session's context. The user message repeats
// every fact once, making wire occurrences attributable (note in system + user message).
async function cardB13(ctx) {
  const prev = ctx.b12
  if (!prev) {
    return { id: 'B13', status: 'blocked', mechanism: 'depends on B12 (L session)', findings: [], numbers: {} }
  }
  const probeEvents = readProbe(prev.project.probeOutFile)
  const probeSessionIds = [...new Set(probeEvents.map(e => e.sessionID).filter(Boolean))]
  const noteSessionId = probeSessionIds[0] ?? prev.sessionId
  const facts = [MARKERS.a.title, ...MARKERS.a.details, MARKERS.b.title, ...MARKERS.b.details]
  const note = [
    '# CMP note (bench)',
    '',
    '## Facts',
    ...facts.map((f, i) => `- Fact ${i + 1}: ${f} (synthetic bench fact)`),
    '',
    '## Next steps',
    '- none (bench)'
  ].join('\n')
  await mkdir(join(prev.project.dir, '.opencode', 'cmp', 'sessions'), { recursive: true })
  await writeFile(notePathFor(prev.project.dir, noteSessionId), note)
  const message = `Bench B13: repeat each fact once, then reply pong: ${facts.join(' ')}`
  const startIdx = ctx.cap1.captured.length
  const turn = await runTurnWithRetry({ project: prev.project, sessionId: noteSessionId, message })
  const window = ctx.cap1.captured.slice(startIdx)
  const main = findTurnMain(window, MARKERS.b.title)
  if (!main) {
    return { id: 'B13', status: 'blocked', mechanism: 'note written, but no main chat request captured in the turn window', findings: [turnFact(turn)], numbers: { attempts: turn.attempts.length } }
  }
  const whole = JSON.stringify(main.parsed)
  const counts = {}
  for (const f of facts) counts[f] = countOccurrences(whole, f)
  const dupCount = facts.filter(f => counts[f] >= 2).length
  ctx.b13 = { project: prev.project, sessionId: noteSessionId, turn, main, counts }
  ctx.turns.push({ arm: 'L', sessionId: noteSessionId, turn, project: prev.project })
  const ok = turn.exit === 0 && !turn.timedOut
  const retried = turn.attempts.length > 1
  const frozenLoaded = await frozenLoadedWithRetry(ctx.frozen.dir)
  return {
    id: 'B13',
    status: ok ? 'done' : 'partial',
    mechanism: 'same L session as B12 resumed over HTTP (POST /prompt on existing id); synthetic note at frozen-plugin path; user message repeats each fact once',
    findings: [
      turnFact(turn) + (retried ? ' (retried: session recreated as -r2)' : ''),
      `frozen plugin loaded in host log=${frozenLoaded}`,
      `note session id=${noteSessionId} (probe-observed session ids=${JSON.stringify(probeSessionIds)}); note bytes=${note.length}`,
      `occurrences per fact on the wire: ${JSON.stringify(counts)} (expected >=2: note in system + user message; 1 means the note did not reach the wire)`,
      `facts with duplicate occurrences: ${dupCount}/${facts.length}`
    ],
    numbers: { wallMs: turn.ms, exit: turn.exit, attempts: turn.attempts.length, counts, dupCount, noteBytes: note.length, frozenLoaded }
  }
}

// ---- B14: repeat manual compaction with L, compare summary ownership --------
async function cardB14(ctx) {
  const prev = ctx.b13 ?? ctx.b12
  if (!prev) {
    return { id: 'B14', status: 'blocked', mechanism: 'depends on B12/B13 (L session with note)', findings: [], numbers: {} }
  }
  const project = prev.project
  const sessionId = prev.sessionId
  const b10 = ctx.results?.B10 ?? null
  const nOwnership = b10 ? `see B10 numbers (status ${b10.status})` : 'unknown'
  const startIdx = ctx.cap1.captured.length
  const compT = Date.now()
  let comp = { status: 0, body: '' }
  try { comp = await serveApi(project, 'POST', `/api/session/${encodeURIComponent(sessionId)}/compact`, {}) } catch (err) { comp = { status: 0, body: String(err && err.message) } }
  const compMs = Date.now() - compT
  let compacting = null
  const deadline = Date.now() + 90000
  while (Date.now() < deadline) {
    await sleep(2000)
    const probeDb = readDb(project.dbPath)
    const probeRow = probeDb.sessions.find(s => String(s.id) === sessionId) ?? null
    compacting = probeRow ? probeRow.time_compacting ?? null : null
    // Exit early on either signal: time_compacting or a probe compaction hook event.
    if (compacting != null) break
    if (probeEventsForSession(project, sessionId, 'compaction').length > 0) break
  }
  const window = ctx.cap1.captured.slice(startIdx)
  const db = readDb(project.dbPath)
  const row = db.sessions.find(s => String(s.id) === sessionId) ?? null
  if (row && row.time_compacting != null) compacting = row.time_compacting
  const probeEvents = readProbe(project.probeOutFile)
  const compEvents = probeEvents.filter(e => e.kind === 'compaction' && String(e.sessionID ?? '') === String(sessionId))
  const checkpointWire = countOccurrences(JSON.stringify(window.map(c => c.parsed)), 'CMP checkpoint')
  const frozenLoaded = await frozenLoadedWithRetry(ctx.frozen.dir)
  const anyHasResult = compEvents.some(e => e.hasResult === true)
  // frozen v0.2 compaction hook appends '## CMP Checkpoint' to the session note file
  // (append-only: no note file -> silent ENOENT, recorded not assumed).
  const notePath = notePathFor(project.dir, sessionId)
  const noteExists = existsSync(notePath)
  const noteHasCheckpoint = noteExists ? readFileSync(notePath, 'utf8').includes('## CMP Checkpoint') : false
  if (compacting != null || compEvents.length > 0) {
    return {
      id: 'B14', status: 'done',
      mechanism: 'manual POST /api/session/:id/compact on the L session; summary ownership observed via probe compaction events and wire checkpoint text',
      findings: [
        `compact endpoint status=${comp.status} wall=${compMs}ms; time_compacting=${compacting}; probe compaction events=${compEvents.length} (hasResult at hook=${JSON.stringify(compEvents.map(e => e.hasResult))})`,
        `'CMP checkpoint' occurrences on wire=${checkpointWire}`,
        `note file present=${noteExists}; note contains '## CMP Checkpoint'=${noteHasCheckpoint} (frozen v0.2 appends the checkpoint to the session note on compaction)`,
        `N ownership (B10): ${nOwnership}`,
        `L ownership: frozen plugin loaded=${frozenLoaded}; result present at hook time=${anyHasResult}; ${anyHasResult ? 'frozen plugin pre-filled event.result (probe-observed)' : 'host-generated summary (no plugin result observed at hook time)'}`
      ],
      numbers: { compactStatus: comp.status, compactWallMs: compMs, compacting, compEvents: compEvents.length, checkpointWire, frozenLoaded, anyHasResult, noteExists, noteHasCheckpoint }
    }
  }
  // Fallback: auto-threshold proxy on an L-low project.
  const pt = ctx.b09Main?.usage?.inputTokens ?? null
  if (pt == null) {
    return { id: 'B14', status: 'partial', mechanism: 'compact endpoint did not compact; fallback needs B09 usage (missing)', findings: [`compact status=${comp.status} wall=${compMs}ms; time_compacting=${compacting}`], numbers: { compactStatus: comp.status, compactWallMs: compMs, compacting } }
  }
  const low = await applyLowLimit(ctx, 'Llow', { context: pt, input: pt, output: 1024 }, 256)
  const sid2 = `ses_b14f_${Date.now() % 1000000}`
  const startIdx2 = ctx.cap1.captured.length
  const turn2 = await runTurnWithRetry({ project: low, sessionId: sid2, message: 'Bench B14 fallback: reply with exactly one word: pong' })
  const window2 = ctx.cap1.captured.slice(startIdx2)
  const db2 = readDb(low.dbPath)
  const row2 = db2.sessions.find(s => String(s.id) === sid2) ?? null
  const compacting2 = row2 ? row2.time_compacting ?? null : null
  const probe2 = readProbe(low.probeOutFile)
  const comp2 = probe2.filter(e => e.kind === 'compaction' && String(e.sessionID ?? '') === sid2)
  const checkpoint2 = countOccurrences(JSON.stringify(window2.map(c => c.parsed)), 'CMP checkpoint')
  const frozenLoadedLow = await frozenLoadedWithRetry(ctx.frozen.dir)
  ctx.turns.push({ arm: 'Llow', sessionId: sid2, turn: turn2, project: low })
  return {
    id: 'B14', status: 'partial',
    mechanism: 'manual /compact endpoint did not compact; auto-threshold proxy on L-low (recorded substitution); frozen plugin sets event.result only when unset',
    findings: [
      `manual attempt: compact status=${comp.status} wall=${compMs}ms; time_compacting=${compacting}`,
      `auto proxy: ${turnFact(turn2)}; time_compacting=${compacting2 != null}; captures during turn=${window2.length}`,
      `L ownership: frozen plugin loaded=${frozenLoadedLow}; probe compaction events=${comp2.length} (hasResult at hook=${JSON.stringify(comp2.map(e => e.hasResult))}, resultKeys=${JSON.stringify(comp2.map(e => e.resultKeys))}); 'CMP checkpoint' on wire=${checkpoint2}`,
      `N ownership (B10): ${nOwnership} — comparison: frozen v0.2 pre-fills the compaction result when unset; stock host generates it`
    ],
    numbers: { manualStatus: comp.status, manualWallMs: compMs, manualCompacting: compacting, proxyWallMs: turn2.ms, proxyExit: turn2.exit, proxyCompacting: compacting2, proxyCaptures: window2.length, compEvents: comp2.length, checkpointWire: checkpoint2, frozenLoaded: frozenLoadedLow }
  }
}
// ---- B15: persisted ids after native return (digest baseline) ---------------
// Mechanism a: HTTP API response ids (prompt-response message ids recorded per turn).
// Mechanism b: bench-probe JSONL id fields. Digest baseline: sha256 over the sorted
// canonical id set read read-only from each arm's SQLite.
async function cardB15(ctx) {
  const arms = {}
  for (const [key, project] of Object.entries(ctx.projects)) {
    const db = readDb(project.dbPath)
    const sessionIds = db.sessions.map(s => String(s.id))
    const messageIds = db.messages.map(m => {
      try { return String(JSON.parse(String(m.data ?? '{}')).id ?? m.id) } catch { return String(m.id) }
    })
    const partIds = db.parts.map(p => String(p.id))
    const allIds = [...new Set([...sessionIds, ...messageIds, ...partIds])].sort()
    arms[key] = {
      exists: db.exists,
      error: db.error,
      sessionCount: sessionIds.length,
      messageCount: messageIds.length,
      partCount: partIds.length,
      compacting: db.sessions.map(s => ({ id: String(s.id), timeCompacting: s.time_compacting ?? null })),
      idCount: allIds.length,
      digestBaseline: allIds.length > 0 ? sha256(Buffer.from(JSON.stringify(allIds))) : null
    }
  }
  const apiIds = [...new Set(ctx.turns.filter(t => t.arm === 'N').flatMap(t => t.turn.apiIds ?? []))]
  const probeFile = probePath(ctx.projects.N)
  const probeEvents = existsSync(probeFile)
    ? readFileSync(probeFile, 'utf8').split('\n').filter(Boolean)
      .flatMap(line => { try { return [JSON.parse(line)] } catch { return [] } })
    : []
  const probeIds = [...new Set(probeEvents.flatMap(e => (Array.isArray(e.messages) ? e.messages : []).map(m => m && m.id).filter(Boolean)))]
  const aInB = apiIds.length > 0 && apiIds.every(id => probeIds.includes(id))
  return {
    id: 'B15',
    status: Object.values(arms).some(a => a.messageCount > 0) ? 'done' : 'partial',
    mechanism: 'ids read read-only from per-arm SQLite (session_v2/session_message/session_part) after native returns; mechanism a = HTTP API response ids (prompt responses); mechanism b = probe JSONL ids',
    findings: [
      `digest baselines per arm: ${JSON.stringify(Object.fromEntries(Object.entries(arms).map(([k, v]) => [k, v.digestBaseline])))}`,
      `counts (sessions/messages/parts) per arm: ${JSON.stringify(Object.fromEntries(Object.entries(arms).map(([k, v]) => [k, [v.sessionCount, v.messageCount, v.partCount]])))}`,
      `compaction flags: ${JSON.stringify(Object.fromEntries(Object.entries(arms).map(([k, v]) => [k, v.compacting])))}`,
      `mechanism a ids=${apiIds.length}; mechanism b ids=${probeIds.length}; a subset of b = ${aInB}`
    ],
    numbers: arms
  }
}
function probePath(project) {
  return project.probeOutFile
}

// ---- B16: gate B — runtime observer equivalence -----------------------------
// Chain: cap1 -> observer -> cap2 -> upstream. Equivalence = digest-multiset
// equality across all three layers + normalized-envelope equality per matched
// digest + a direct replay to upstream bypassing the observer.
function postJson(url, body) {
  return new Promise((resolve) => {
    const u = new URL(url)
    const req = httpRequest({
      host: u.hostname, port: u.port, path: u.pathname + u.search, method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${UPSTREAM.apiKey}` }
    }, (res) => {
      const chunks = []
      res.on('data', c => chunks.push(c))
      res.on('end', () => {
        let usage = null
        try { usage = JSON.parse(Buffer.concat(chunks).toString('utf8')).usage ?? null } catch { /* ignore */ }
        resolve({ status: res.statusCode, usage })
      })
    })
    req.on('error', () => resolve({ status: 0, usage: null }))
    req.end(JSON.stringify(body))
  })
}

async function cardB16(ctx) {
  const cap1 = ctx.cap1.captured
  const recs = ctx.observer.records()
  const cap2 = ctx.cap2.captured
  const digestCount = (items) => {
    const counts = {}
    for (const d of items) counts[d] = (counts[d] ?? 0) + 1
    return counts
  }
  const m1 = digestCount(cap1.map(c => c.digest))
  const mo = digestCount(recs.map(r => r.digest))
  const m2 = digestCount(cap2.map(c => c.digest))
  const sameCounts = JSON.stringify(m1) === JSON.stringify(mo) && JSON.stringify(mo) === JSON.stringify(m2)
  const byDigest = {}
  for (const c of cap2) if (!byDigest[c.digest]) byDigest[c.digest] = c
  let envelopesEqual = true
  let compared = 0
  for (const c of cap1) {
    const other = byDigest[c.digest]
    if (!other || !c.parsed || !other.parsed) continue
    compared += 1
    try {
      if (JSON.stringify(normalizeRequest(c.parsed)) !== JSON.stringify(normalizeRequest(other.parsed))) envelopesEqual = false
    } catch { envelopesEqual = false }
  }
  const main = cap1.filter(c => c.parsed && Array.isArray(c.parsed.messages)).sort((a, b) => b.bytes - a.bytes)[0] ?? null
  let direct = { status: 0, usage: null }
  if (main) direct = await postJson('http://127.0.0.1:8080/v1/chat/completions', main.parsed)
  const equivalent = sameCounts && envelopesEqual && compared > 0 && direct.status === 200
  return {
    id: 'B16',
    status: equivalent ? 'done' : 'blocked',
    mechanism: 'runtime equivalence gate: digest-multiset equality across cap1/observer/cap2, normalized-envelope equality per matched digest, direct replay to 127.0.0.1:8080 without observer',
    findings: [
      `requests: cap1=${cap1.length} observer=${recs.length} cap2=${cap2.length}; digest multisets equal=${sameCounts}`,
      `envelopes compared=${compared}; all equal=${envelopesEqual}`,
      `direct replay status=${direct.status}; usage=${JSON.stringify(direct.usage)}`,
      equivalent ? 'observer equivalent at runtime — live claims unblocked' : 'NOT equivalent — live claims blocked'
    ],
    numbers: { cap1: cap1.length, observer: recs.length, cap2: cap2.length, sameCounts, compared, envelopesEqual, directStatus: direct.status }
  }
}

// ---- evidence formatting ----------------------------------------------------
function cardLines(card) {
  const lines = [`## ${card.id}`, `status: ${card.status}`, `mechanism: ${card.mechanism}`, 'findings:']
  for (const finding of card.findings) lines.push(`- ${finding}`)
  const numbers = card.numbers ?? {}
  if (Object.keys(numbers).length > 0) lines.push(`numbers: ${JSON.stringify(numbers)}`)
  return lines
}

// ---- main --------------------------------------------------------------------
async function main() {
  const startedAt = nowIso()
  const cap2 = await startCapture(8080)
  const observer = createObserver({ upstream: { url: `http://127.0.0.1:${cap2.port}/v1`, apiKey: UPSTREAM.apiKey } })
  await observer.listen()
  const cap1 = await startCapture(observer.address().port)
  const ctx = {
    cap1, cap2, observer, startedAt, projects: {}, results: {}, turns: [],
    observerFor: (digest) => observer.records().find(r => r.digest === digest) ?? null,
    log: (...args) => console.log(...args)
  }
  const frozen = await extractFrozen(await mkdtemp(join(tmpdir(), 'ef-native-frozen-')))
  ctx.frozen = frozen
  let xdgHome = null
  if (XDG_ISOLATION) xdgHome = await mkdtemp(join(tmpdir(), 'ef-native-cfghost-'))
  ctx.projects.N = await makeProject({ arm: 'N', capPort: cap1.port, xdgHome })
  ctx.projects.L = await makeProject({ arm: 'L', capPort: cap1.port, withFrozen: true, frozenDir: frozen.dir, xdgHome })
  ctx.projects.Nlow = await makeProject({ arm: 'Nlow', capPort: cap1.port, xdgHome })
  ctx.projects.Llow = await makeProject({ arm: 'Llow', capPort: cap1.port, withFrozen: true, frozenDir: frozen.dir, xdgHome })
  ctx.applyLowLimit = (armKey, limit, buffer) => applyLowLimit(ctx, armKey, limit, buffer)

  await writeFile(join(benchDir, 'out', 'native.md'), [
    '# Native differential runtime lane (Section B: B09-B16)',
    `generated: ${startedAt} — bench/run-native.mjs (zero deps, ESM, node ${process.version}, ${process.platform})`,
    `host: opencode v2.6.5 via ${HOST_CMD} (npx cache); frozen v0.2 plugin extracted from commit ${FROZEN_COMMIT} (git show index.mjs/cli.mjs/package.json — NOT current HEAD)`,
    `frozen digests: index=${frozen.digest['index.mjs'].slice(0, 16)}… cli=${frozen.digest['cli.mjs'].slice(0, 16)}… package=${frozen.digest['package.json'].slice(0, 16)}…`,
    `turn topology (recorded deviation): \`run --standalone\` stalls on this host after "cli starting" — serve child LISTENING but parent never connects (inspect2/3 netstat); exp1-exp5 ruled out config delta, autoupdate/models-fetch knobs, mcp and DB state. Turns are driven via the v2 HTTP API (POST /api/session, /prompt, /compact) against one long-lived \`serve --hostname 127.0.0.1 --port <p>\` per project (fresh DB, Basic auth); completion verified read-only from the arm DB. Manual compaction uses the real /compact endpoint.`,
    `routing strategy: B — project mirrors the global 'strata' provider as '${OBS_PROVIDER}' (baseURL -> capture proxy); session model ref ${OBS_MODEL}; every model call routed through the observer`,
    `wire chain: opencode serve -> capture proxy 1 -> bench observer (literal) -> capture proxy 2 -> ${UPSTREAM.url} (apiKey attached by observer, never recorded)`,
    `plugin symmetry: N=[omniroute-v2, bench-probe]; L=[omniroute-v2, frozen v0.2, bench-probe]; explicit arrays in both arms`,
    `compaction: {auto:true, buffer:16384} explicit; per-project limit/buffer deviations recorded inline`,
    `timeout: ${TIMEOUT_MS}ms per turn (spec 10-120s — HTTP turns observed ~20s, within spec); serve boot poll <= 60s; retry once on transient failure`,
    `fresh OPENCODE_DB per arm; OPENCODE_DISABLE_AUTOUPDATE=1, OPENCODE_DISABLE_MODELS_FETCH=1`,
    `markers fixture: bench/fixtures/markers.json (allowlist; this file carries markers, ids, counts, digests, usage and paraphrases only — no raw prompt bodies)`
  ].join('\n') + '\n')

  const only = process.env.NATIVE_CARDS
    ? process.env.NATIVE_CARDS.split(',').map(s => s.trim().toUpperCase()).filter(Boolean)
    : null
  const allCards = [
    ['B09', cardB09], ['B10', cardB10], ['B11', cardB11], ['B12', cardB12],
    ['B13', cardB13], ['B14', cardB14], ['B15', cardB15], ['B16', cardB16]
  ]
  const cards = only ? allCards.filter(([id]) => only.includes(id)) : allCards
  for (const [id, run] of cards) {
    ctx.log(`[native] ${id} starting ...`)
    try {
      ctx.results[id] = await run(ctx)
    } catch (err) {
      ctx.results[id] = { id, status: 'blocked', mechanism: `harness error: ${String(err && err.message)}`, findings: [], numbers: {} }
    }
    appendEvidence(cardLines(ctx.results[id]))
    ctx.log(`[native] ${id} -> ${ctx.results[id].status}`)
  }

  const summary = ['', '## Findings summary', '']
  for (const [id] of cards) {
    const card = ctx.results[id]
    summary.push(`- ${id}: ${card.status} — ${(card.findings[0] ?? card.mechanism).slice(0, 140)}`)
  }
  summary.push('', '## Blocked items', '')
  const blocked = cards.map(([id]) => ctx.results[id]).filter(card => card.status === 'blocked')
  if (blocked.length === 0) summary.push('- none')
  for (const card of blocked) summary.push(`- ${card.id}: ${card.mechanism}`)
  appendEvidence(summary)

  for (const project of Object.values(ctx.projects)) {
    if (project.serve && project.serve.alive) await killTree(project.serve.child.pid)
  }
  cap1.server.close()
  await observer.close()
  cap2.server.close()
  ctx.log(`[native] done; evidence: ${evidencePath}`)
  process.exit(0)
}

main().catch((err) => {
  console.error('[native] fatal:', err)
  process.exit(1)
})