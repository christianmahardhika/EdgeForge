// bench/run-repair.mjs
// C20/C21 runtime replay: the REPAIRED plugin (working-tree index.mjs at HEAD)
// under the live host, reusing the B-2 serve+HTTP topology (bench/run-native.mjs
// patterns; LN-021). Three arms (run 1 established the host default session
// agent is 'build' — probe-observed; the repaired plugin scopes both hooks to
// options.agents ?? ['orchestrator'], design R2, so an unaligned arm is inert):
//   Rdef   — repaired plugin, default options. Agent mismatch ('build' not in
//            ['orchestrator']) scopes both hooks out: stock system, no
//            checkpoint, while the unscoped probe still records the compaction
//            event (hasResult=false — host native summary path).
//   Ralign — repaired plugin, options {agents:['build']} aligned to the
//            observed host agent. Pre-written synthetic note, two turns with a
//            manual /compact between them. Proves (C20): event.result unset at
//            every compaction hook (host native summary runs — contrast frozen
//            v0.2 pre-fill, B14), '[edgeforge]' guide+session line on the wire,
//            and EXACTLY ONE '## CMP Checkpoint' across two compactions (dedup).
//   Doff   — repaired plugin with an EMPTY allowlist (agents: [] ⇒ disabled per
//            C04–C07). One turn + manual /compact. Proves (C21): zero
//            '[edgeforge]' markers on the wire, zero allowlisted plugin markers,
//            and no plugin-written note files (no session writes).
//
// Wire chain identical to B-2: serve -> cap1 -> observer -> cap2 -> :8080/v1.
// Evidence discipline (R4): console emits markers/ids/counts/digests/timings
// only — never raw prompt bodies. A JSON dump lands in the temp dir.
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
const UPSTREAM = { url: 'http://127.0.0.1:8080/v1', apiKey: 'strata-local' }
const GLOBAL_CONFIG = join(process.env.USERPROFILE, '.config', 'opencode', 'opencode.json')
const MARKERS = JSON.parse(await readFile(join(benchDir, 'fixtures', 'markers.json'), 'utf8'))
const TIMEOUT_MS = Number(process.env.REPAIR_TIMEOUT_MS ?? 120000)

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')
const stripBom = (text) => text.replace(/^\uFEFF/, '')
const nowIso = () => new Date().toISOString()
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const q = (s) => `"${s}"`
const killTree = (pid) => new Promise((resolve) => execFile('taskkill.exe', ['/PID', String(pid), '/T', '/F'], () => resolve()))

function countOccurrences(text, needle) {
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

async function ensureServe(project) {
  if (project.serve && project.serve.alive) return project.serve
  const port = 4900 + Math.floor(Math.random() * 90)
  const password = `repair-${Math.random().toString(36).slice(2, 12)}`
  const cmdLine = [HOST_CMD, 'serve', '--hostname', '127.0.0.1', '--port', String(port)].map(q).join(' ')
  // Node >= 22 rejects array-form spawn of .cmd shims; spawn through the shell
  // (B-2 pattern). The serve child receives its Basic-auth password via env.
  const child = spawn(cmdLine, { cwd: project.dir, shell: true, env: { ...process.env, ...project.env, OPENCODE_SERVER_PASSWORD: password } })
  const serve = { child, port, password, alive: true }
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
  if (!ready) throw new Error(`serve not ready within 60s (port ${port})`)
  project.serve = serve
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

async function runTurn({ project, sessionId, message }) {
  const t0 = Date.now()
  const rec = { exit: 1, ms: 0, timedOut: false, success: false, sessionId, messageIds: [], stderr: '' }
  try {
    await ensureServe(project)
    const session = await ensureSession(project, sessionId)
    if (!session.created) { rec.stderr = `session ${session.status}`; rec.ms = Date.now() - t0; return rec }
    // Resume safety (C20 Ralign turn 2): count existing assistant rows so the
    // poll waits for THIS turn's assistant row, not the previous turn's.
    rec.baseline = 0
    if (existsSync(project.dbPath)) {
      try {
        const d = new DatabaseSync(project.dbPath, { readOnly: true })
        rec.baseline = d.prepare('SELECT COUNT(*) AS n FROM session_message WHERE session_id = ? AND type = ?').get(sessionId, 'assistant')?.n ?? 0
        d.close()
      } catch { rec.baseline = 0 }
    }
    const prompt = await serveApi(project, 'POST', `/api/session/${encodeURIComponent(sessionId)}/prompt`, { text: message })
    if (prompt.status !== 200) { rec.stderr = `prompt ${prompt.status}`; rec.ms = Date.now() - t0; return rec }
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
  } catch (err) { rec.stderr += ` harness: ${String(err && err.message)}` }
  rec.ms = Date.now() - t0
  return rec
}

async function runTurnWithRetry({ project, sessionId, message }) {
  const first = await runTurn({ project, sessionId, message })
  if (first.success && first.messageIds.length > 0) return { ...first, attempts: [first] }
  const second = await runTurn({ project, sessionId: `${sessionId}-r2`, message })
  const best = first.success ? first : second
  return { ...best, attempts: [first, second] }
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

// ---- message text helpers (B-2 pattern) -------------------------------------
function textOf(message) {
  if (!message) return ''
  if (typeof message.content === 'string') return message.content
  if (Array.isArray(message.content)) return message.content.map((p) => (p && typeof p.text === 'string') ? p.text : '').join('\n')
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
function describeCompactionSummary(db, sessionId) {
  try {
    const rows = db.messages.filter((m) => String(m.session_id ?? m.sessionId ?? '') === String(sessionId))
    for (const row of rows) {
      let data = null
      try { data = JSON.parse(String(row.data ?? '{}')) } catch { continue }
      const text = typeof data.text === 'string' ? data.text : Array.isArray(data.content) ? data.content.map((c) => (c && typeof c.text === 'string') ? c.text : '').join(' ') : ''
      if (/summar|checkpoint|CMP/i.test(text) && text.length > 40) {
        return `len=${text.length} sha256=${sha256(Buffer.from(text)).slice(0, 16)}`
      }
    }
    return `no summary-like message found among ${rows.length} rows`
  } catch (err) { return `extraction error: ${String(err && err.message)}` }
}

// ---- plugin packaging -------------------------------------------------------
// Copy the REPAIRED plugin (working tree = HEAD) into a throwaway package dir.
// index.mjs imports ./storage.mjs and ./src/project.mjs, so all five files ship.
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

async function makeProject({ arm, capPort, pluginDir, pluginOptions }) {
  const dir = await mkdtemp(join(tmpdir(), `ef-repair-${arm}-`))
  const globalCfg = JSON.parse(stripBom(await readFile(GLOBAL_CONFIG, 'utf8')))
  const strata = globalCfg.providers.strata
  const omni = (globalCfg.plugins ?? []).find((p) => typeof p.package === 'string' && p.package.includes('omni'))
  const provider = structuredClone(strata)
  provider.name = 'Strata observed'
  provider.settings = { ...provider.settings, baseURL: `http://127.0.0.1:${capPort}/v1` }
  const cfg = { providers: { [OBS_PROVIDER]: provider }, model: OBS_MODEL, compaction: { auto: true, buffer: 16384 } }
  const plugins = []
  if (omni) plugins.push({ package: omni.package, options: omni.options })
  plugins.push(pluginOptions === undefined ? { package: fileUrl(pluginDir) } : { package: fileUrl(pluginDir), options: pluginOptions })
  const probeOutFile = join(dir, 'probe.jsonl')
  const probePkg = await makeProbePackage(dir)
  plugins.push({ package: fileUrl(probePkg), options: { outFile: probeOutFile } })
  cfg.plugins = plugins
  await writeFile(join(dir, 'opencode.json'), JSON.stringify(cfg, null, 2))
  const env = {
    OPENCODE_DB: join(dir, 'bench.db'),
    OPENCODE_DISABLE_AUTOUPDATE: '1',
    OPENCODE_DISABLE_MODELS_FETCH: '1'
  }
  return { dir, env, probeOutFile, serve: null, dbPath: env.OPENCODE_DB }
}

function notePathFor(dir, sessionId) {
  const suffix = sha256(Buffer.from(String(sessionId))).slice(0, 16)
  return join(dir, '.opencode', 'cmp', 'sessions', `session-${sessionId}-${suffix}.md`)
}
function listNoteFiles(dir) {
  const base = join(dir, '.opencode', 'cmp', 'sessions')
  if (!existsSync(base)) return []
  return readdirSync(base)
}
function probeEventsForSession(project, sessionId, kind) {
  if (!existsSync(project.probeOutFile)) return []
  return readFileSync(project.probeOutFile, 'utf8').split('\n').filter(Boolean)
    .flatMap((line) => { try { return [JSON.parse(line)] } catch { return [] } })
    .filter((e) => e.kind === kind && String(e.sessionID ?? '') === String(sessionId))
}

// ---- shared compact helper ----------------------------------------------------
// POST /compact, then wait (bounded) for a co-signal: time_compacting set in
// the arm DB or the probe compaction-event count reaching wantEvents (LN-021:
// time_compacting is unreliable; probe events are the reliable co-signal).
async function compactOnce(project, sid, wantEvents, deadlineMs) {
  const t0 = Date.now()
  let comp = { status: 0, body: '' }
  try { comp = await serveApi(project, 'POST', `/api/session/${encodeURIComponent(sid)}/compact`, {}) } catch (err) { comp = { status: 0, body: String(err && err.message) } }
  let compacting = null
  const deadline = Date.now() + deadlineMs
  while (Date.now() < deadline) {
    await sleep(2000)
    const db = readDb(project.dbPath)
    const row = db.sessions.find((s) => String(s.id) === sid) ?? null
    compacting = row ? row.time_compacting ?? null : null
    if (compacting != null) break
    if (probeEventsForSession(project, sid, 'compaction').length >= wantEvents) break
  }
  return {
    status: comp.status, wallMs: Date.now() - t0,
    compactingSet: compacting != null,
    compEventsAfter: probeEventsForSession(project, sid, 'compaction').length
  }
}

function benchNote() {
  return [
    '# CMP note (bench)', '', '## Facts',
    `- Fact 1: ${MARKERS.a.title} (synthetic bench fact)`,
    `- Fact 2: ${MARKERS.b.title} (synthetic bench fact)`,
    '', '## Next steps', '- none (bench)'
  ].join('\n')
}

// ---- C20: repaired plugin under the live host (Rdef + Ralign, one verdict) ---
async function cardC20(ctx) {
  // --- Rdef: default options; hooks scoped out by the agent mismatch (R2) ---
  const rdef = ctx.projects.Rdef
  const defSid = `ses_c20d_${Date.now() % 1000000}`
  const defStart = ctx.cap1.captured.length
  await mkdir(join(rdef.dir, '.opencode', 'cmp', 'sessions'), { recursive: true })
  await writeFile(notePathFor(rdef.dir, defSid), benchNote())
  const defTurn = await runTurnWithRetry({ project: rdef, sessionId: defSid, message: `Bench C20-Rdef: reply with exactly one word: pong. ${MARKERS.b.title}` })
  const defMain = findTurnMain(ctx.cap1.captured.slice(defStart), MARKERS.b.title)
  let defCompact = null
  if (defMain) {
    const sid = defTurn.sessionId
    if (sid !== defSid && !existsSync(notePathFor(rdef.dir, sid))) await writeFile(notePathFor(rdef.dir, sid), benchNote())
    const compact = await compactOnce(rdef, sid, 1, 45000)
    const compEvents = probeEventsForSession(rdef, sid, 'compaction')
    const noteExists = existsSync(notePathFor(rdef.dir, sid))
    const sys = systemText(defMain.parsed)
    defCompact = {
      sessionId: sid,
      turnExit: defTurn.exit, turnSuccess: defTurn.success, wallMs: defTurn.ms, attempts: defTurn.attempts.length,
      compactStatus: compact.status, compactWallMs: compact.wallMs, compactingSet: compact.compactingSet,
      compEvents: compEvents.length, hasResults: compEvents.map((e) => e.hasResult),
      agentsObserved: probeEventsForSession(rdef, sid, 'context').map((e) => e.agent),
      edgeforge: countOccurrences(sys, '[edgeforge]'), systemChars: sys.length,
      noteExists,
      checkpointCount: noteExists ? countOccurrences(readFileSync(notePathFor(rdef.dir, sid), 'utf8'), '## CMP Checkpoint') : 0
    }
  }
  const defOk = !!defCompact && defCompact.turnSuccess && defCompact.compactStatus === 200
    && defCompact.compEvents >= 1 && defCompact.hasResults.every((h) => h === false)
    && defCompact.edgeforge === 0 && defCompact.checkpointCount === 0 && defCompact.noteExists

  // --- Ralign: agents:['build'] aligned to the observed host agent ---
  const ralign = ctx.projects.Ralign
  const alSid = `ses_c20a_${Date.now() % 1000000}`
  const alStart = ctx.cap1.captured.length
  await mkdir(join(ralign.dir, '.opencode', 'cmp', 'sessions'), { recursive: true })
  await writeFile(notePathFor(ralign.dir, alSid), benchNote())
  const alTurn1 = await runTurnWithRetry({ project: ralign, sessionId: alSid, message: `Bench C20-Ralign turn 1: reply with exactly one word: pong. ${MARKERS.b.title}` })
  const alSid2 = alTurn1.sessionId
  if (alTurn1.success && alSid2 !== alSid && !existsSync(notePathFor(ralign.dir, alSid2))) await writeFile(notePathFor(ralign.dir, alSid2), benchNote())
  const alCompact1 = alTurn1.success ? await compactOnce(ralign, alSid2, 1, 45000) : null
  // Plain runTurn (no retry): a transient failure records a partial with a
  // reason (R5) instead of splitting the dedup story across two sessions.
  const alTurn2 = alTurn1.success
    ? await runTurn({ project: ralign, sessionId: alSid2, message: `Bench C20-Ralign turn 2: reply with exactly one word: pong. ${MARKERS.a.title}` })
    : { exit: 1, ms: 0, success: false, sessionId: alSid2, messageIds: [], stderr: 'skipped (turn 1 failed)' }
  const alCompact2 = alTurn2.success ? await compactOnce(ralign, alSid2, 2, 60000) : null
  const alMain = findTurnMain(ctx.cap1.captured.slice(alStart), MARKERS.a.title)
  const alSys = alMain ? systemText(alMain.parsed) : ''
  const alCompEvents = probeEventsForSession(ralign, alSid2, 'compaction')
  const alNotePath = notePathFor(ralign.dir, alSid2)
  const alNoteExists = existsSync(alNotePath)
  const align = {
    sessionId: alSid2,
    turn1Exit: alTurn1.exit, turn1Success: alTurn1.success, turn1Ms: alTurn1.ms,
    turn2Exit: alTurn2.exit, turn2Success: alTurn2.success, turn2Ms: alTurn2.ms,
    compact1: alCompact1, compact2: alCompact2,
    compEvents: alCompEvents.length, hasResults: alCompEvents.map((e) => e.hasResult),
    agentsObserved: probeEventsForSession(ralign, alSid2, 'context').map((e) => e.agent),
    edgeforge: countOccurrences(alSys, '[edgeforge]'), systemChars: alSys.length,
    noteExists: alNoteExists,
    checkpointCount: alNoteExists ? countOccurrences(readFileSync(alNotePath, 'utf8'), '## CMP Checkpoint') : 0,
    summaryShape: alMain ? describeCompactionSummary(readDb(ralign.dbPath), alSid2) : 'n/a (no main capture)'
  }
  const alignOk = !!alCompact1 && !!alCompact2
    && alTurn1.success && alTurn2.success
    && alCompact1.status === 200 && alCompact2.status === 200
    && align.compEvents >= 2 && align.hasResults.every((h) => h === false)
    && align.edgeforge >= 1 && align.noteExists && align.checkpointCount === 1

  const ok = defOk && alignOk
  return {
    id: 'C20',
    status: ok ? 'done' : 'partial',
    findings: [
      `Rdef (default options): turn exit=${defCompact?.turnExit} success=${defCompact?.turnSuccess} wall=${defCompact?.wallMs}ms attempts=${defCompact?.attempts}; /compact status=${defCompact?.compactStatus} wall=${defCompact?.compactWallMs}ms; probe compEvents=${defCompact?.compEvents} hasResult=${JSON.stringify(defCompact?.hasResults ?? [])}; agents observed=${JSON.stringify(defCompact?.agentsObserved ?? [])}`,
      `Rdef wire: '[edgeforge]' in system=${defCompact?.edgeforge} (expected 0 — hooks scoped out by agent mismatch, design R2); system chars=${defCompact?.systemChars} (stock baseline 15421 per B09); note exists=${defCompact?.noteExists}; checkpoint count=${defCompact?.checkpointCount} (expected 0)`,
      `Ralign (agents:['build']): turn1 exit=${align.turn1Exit} success=${align.turn1Success} wall=${align.turn1Ms}ms; turn2 exit=${align.turn2Exit} success=${align.turn2Success} wall=${align.turn2Ms}ms; /compact x2 status=${align.compact1?.status}/${align.compact2?.status}; agents observed=${JSON.stringify(align.agentsObserved)}`,
      `Ralign probe compEvents=${align.compEvents} hasResult=${JSON.stringify(align.hasResults)} (all false => repaired plugin leaves result unset; host native summary runs — contrast frozen v0.2 pre-fill, B14 hasResult=[true])`,
      `Ralign wire: '[edgeforge]' in system=${align.edgeforge} (expected >=1: guide + active-session line); system chars=${align.systemChars}`,
      `Ralign note exists=${align.noteExists}; '## CMP Checkpoint' occurrences=${align.checkpointCount} (expected exactly 1 — dedup across ${align.compEvents} compaction-hook firings)`,
      `Ralign summary shape: ${align.summaryShape}`
    ],
    numbers: { def: defCompact, align: align, defOk, alignOk }
  }
}

// ---- C21: repaired plugin disabled (empty allowlist) ------------------------
async function cardC21(ctx) {
  const project = ctx.projects.Doff
  const sessionId = `ses_c21_${Date.now() % 1000000}`
  const startIdx = ctx.cap1.captured.length
  const turn = await runTurnWithRetry({ project, sessionId, message: `Bench C21: reply with exactly one word: pong. ${MARKERS.b.title}` })
  const window = ctx.cap1.captured.slice(startIdx)
  const main = findTurnMain(window, MARKERS.b.title)
  const sid = turn.sessionId
  // Manual compaction on the disabled arm: host compaction path runs, plugin writes nothing.
  let comp = { status: 0, body: '' }
  let compWallMs = 0
  if (main) {
    const t0 = Date.now()
    try { comp = await serveApi(project, 'POST', `/api/session/${encodeURIComponent(sid)}/compact`, {}) } catch (err) { comp = { status: 0, body: String(err && err.message) } }
    compWallMs = Date.now() - t0
    const deadline = Date.now() + 30000
    while (Date.now() < deadline) {
      await sleep(2000)
      if (probeEventsForSession(project, sid, 'compaction').length > 0) break
    }
  }
  if (!main) {
    return { id: 'C21', status: 'blocked', findings: [`no main capture; turn exit=${turn.exit} stderr=${turn.stderr.slice(0, 160)}`], numbers: { attempts: turn.attempts.length } }
  }
  const sys = systemText(main.parsed)
  const edgeforge = countOccurrences(sys, '[edgeforge]')
  const allowHits = MARKERS.allow.filter((m) => countOccurrences(sys, m) > 0)
  const noteFiles = listNoteFiles(project.dir)
  const checkpointCount = noteFiles.reduce((acc, name) => {
    const text = readFileSync(join(project.dir, '.opencode', 'cmp', 'sessions', name), 'utf8')
    return acc + countOccurrences(text, '## CMP Checkpoint')
  }, 0)
  const compEvents = probeEventsForSession(project, sid, 'compaction')
  const ctxAgents = probeEventsForSession(project, sid, 'context').map((e) => e.agent)
  const ok = turn.success && edgeforge === 0 && allowHits.length === 0 && noteFiles.length === 0 && checkpointCount === 0
  return {
    id: 'C21',
    status: ok ? 'done' : 'partial',
    findings: [
      `turn exit=${turn.exit} success=${turn.success} wall=${turn.ms}ms attempts=${turn.attempts.length} sessionId=${sid}; agents observed=${JSON.stringify(ctxAgents)}`,
      `manual /compact status=${comp.status} wall=${compWallMs}ms; probe compaction events=${compEvents.length} hasResult=${JSON.stringify(compEvents.map((e) => e.hasResult))} (host path runs; plugin disabled)`,
      `'[edgeforge]' in system=${edgeforge} (expected 0); allowlisted plugin markers present=${allowHits.length} (expected 0)`,
      `note files written=${noteFiles.length} ${JSON.stringify(noteFiles)}; '## CMP Checkpoint' occurrences=${checkpointCount} (expected 0 — no plugin session writes)`,
      `system chars=${sys.length}`
    ],
    numbers: {
      turnExit: turn.exit, turnSuccess: turn.success, wallMs: turn.ms, attempts: turn.attempts.length,
      agentsObserved: ctxAgents,
      compactStatus: comp.status, compactWallMs: compWallMs, compEvents: compEvents.length,
      edgeforge, allowHits: allowHits.length, noteFiles: noteFiles.length, checkpointCount, systemChars: sys.length
    }
  }
}

// ---- main -------------------------------------------------------------------
const headDigests = {}
for (const name of ['index.mjs', 'cli.mjs', 'storage.mjs', 'package.json']) {
  headDigests[name] = sha256(readFileSync(join(repoRoot, name)))
}
headDigests['src/project.mjs'] = sha256(readFileSync(join(repoRoot, 'src', 'project.mjs')))
let headCommit = null
try { headCommit = execFileSync('git.exe', ['rev-parse', '--short', 'HEAD'], { cwd: repoRoot, encoding: 'utf8' }).trim() } catch { /* best effort */ }

const cap2 = await startCapture(8080)
const cap1 = await startCapture(cap2.port)
const pluginDir = await mkdtemp(join(tmpdir(), 'ef-repair-plugin-'))
const headPluginDigests = await copyHeadPlugin(pluginDir)

const ctx = {
  cap1, cap2, projects: {},
  pluginDigests: headPluginDigests,
  headCommit
}
ctx.projects.Rdef = await makeProject({ arm: 'Rdef', capPort: cap1.port, pluginDir, pluginOptions: undefined })
ctx.projects.Ralign = await makeProject({ arm: 'Ralign', capPort: cap1.port, pluginDir, pluginOptions: { agents: ['build'] } })
ctx.projects.Doff = await makeProject({ arm: 'Doff', capPort: cap1.port, pluginDir, pluginOptions: { agents: [] } })

console.log(`# C20/C21 runtime replay — repaired plugin @ ${headCommit ?? 'unknown'} (working tree)`)
console.log(`plugin digests: ${JSON.stringify(Object.fromEntries(Object.entries(headPluginDigests).map(([k, v]) => [k, v.slice(0, 16)])))}`)
console.log(`host: ${HOST_CMD}; upstream: ${UPSTREAM.url}; timeout: ${TIMEOUT_MS}ms`)

const results = {}
results.C20 = await cardC20(ctx)
results.C21 = await cardC21(ctx)

for (const project of Object.values(ctx.projects)) {
  if (project.serve && project.serve.alive) await killTree(project.serve.child.pid)
}
cap1.server.close()
cap2.server.close()

const dumpDir = join(tmpdir(), 'ef-repair-replays')
await mkdir(dumpDir, { recursive: true })
const dumpName = `${Date.now()}.json`
writeFileSync(join(dumpDir, dumpName), JSON.stringify({ headCommit, pluginDigests: headPluginDigests, results }, null, 2))
console.log(`\nEVIDENCE ${JSON.stringify(results)}`)
console.log(`dump: ${join(dumpDir, dumpName)}`)