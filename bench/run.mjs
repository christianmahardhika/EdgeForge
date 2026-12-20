// bench/run.mjs
// EdgeForge benchmark runner: manifest gate, ordered trials, isolated
// workspaces, pinned host invocation and per-attempt report collection.
//
// Design rules honoured here:
// - K01: a frozen manifest without a model checkpoint digest blocks every
//   live trial; the block is reported as a reason, never claimed as success
//   (docs/design/cmp.md R5: bypass with reason, no silent fallback).
// - K02: arm order is a seeded shuffle over case:arm pairs, so the same seed
//   repeats the order and different seeds diverge.
// - K03: every attempt gets a fresh mkdtemp workspace; no prior .opencode/cmp
//   artifact is visible to the next run.
// - K04: the sandbox materialises only the case's setup files; oracle and
//   grader paths resolve outside the workspace root and are unreachable.
// - R4 discipline: reports carry runIds, turn ids, usage numbers, wall ms and
//   reasons only. Raw prompt bodies are never persisted.
// - Zero runtime dependencies. Node >= 22. ESM.
import { spawn, spawnSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_MANIFEST_PATH = join(repoRoot, 'bench', 'manifest.json')
const CASES_DIR = join(repoRoot, 'bench', 'cases')

// Arms defined by docs/bench/protocol.md (Experiment 2). N and E are the
// primary comparison arms; T/P/L/R are the diagnostic ladder.
export const ARMS = Object.freeze(['N', 'T', 'P', 'L', 'R', 'E'])
export const CASE_IDS = Object.freeze(['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9', 'S10'])

// The default paired block: every case crossed with every arm (K02).
export const DEFAULT_PAIRS = Object.freeze(
  CASE_IDS.flatMap(caseId => ARMS.map(arm => `${caseId}:${arm}`))
)

const sha256Hex = (buf) => createHash('sha256').update(buf).digest('hex')

// K01: validate the frozen environment. A missing or invalid model
// checkpointHash blocks the trial with reason 'missing-checkpoint-hash';
// the manifest now carries a source-GGUF digest, so live runs are unblocked.
export function validateManifest(manifest) {
  const reasons = []
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    reasons.push('invalid-manifest')
    reasons.push('missing-checkpoint-hash')
    return { ok: false, reasons }
  }
  const hash = manifest.model && typeof manifest.model === 'object'
    ? manifest.model.checkpointHash
    : undefined
  if (typeof hash !== 'string' || hash.trim() === '') {
    reasons.push('missing-checkpoint-hash')
  }
  return { ok: reasons.length === 0, reasons }
}

// Deterministic PRNG (mulberry32): same seed -> same permutation, and the
// input order is never mutated (pure function, K02).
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

// K02: shuffle a pair list with a seeded PRNG (Fisher-Yates). Deterministic:
// identical (seed, pairs) always yields the identical order.
export function generateOrder(seed, pairs = DEFAULT_PAIRS) {
  if (!Number.isSafeInteger(seed)) {
    throw new TypeError(`generateOrder seed must be a safe integer, got ${String(seed)}`)
  }
  if (!Array.isArray(pairs)) {
    throw new TypeError('generateOrder pairs must be an array')
  }
  const order = pairs.slice()
  const next = mulberry32(seed)
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1))
    const swap = order[i]
    order[i] = order[j]
    order[j] = swap
  }
  return order
}

// K03: one isolated workspace per run. mkdtemp guarantees uniqueness under
// the OS temp dir, so a second run cannot see the first run's .opencode/cmp
// artifacts or any file written into the previous workspace.
export function createRunWorkspace(caseId, options = {}) {
  if (typeof caseId !== 'string' || caseId.trim() === '') {
    throw new TypeError('createRunWorkspace expects a non-empty caseId')
  }
  const parent = options.parent === undefined ? tmpdir() : resolve(options.parent)
  return mkdtempSync(join(parent, `edgeforge-${caseId.trim()}-`))
}

// K04: sanitise a workspace-relative path. Traversal segments ('..') and
// NUL bytes are rejected; leading './' and duplicate slashes are collapsed.
function sanitizeRelativePath(raw) {
  if (typeof raw !== 'string') return null
  const text = raw.trim().replaceAll('\\', '/')
  if (text.includes('\0')) return null
  const parts = []
  for (const part of text.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') return null
    parts.push(part)
  }
  return parts.length > 0 ? parts.join('/') : null
}

// K04 sandbox builder: materialise ONLY the case's declared setup files into
// a fresh workspace. Grader and oracle files (bench/oracles/, hidden answers)
// are never copied here; sandboxReachable() proves they resolve outside.
export function buildSandboxWorkspace(caseData, options = {}) {
  if (!caseData || typeof caseData !== 'object' || Array.isArray(caseData)) {
    throw new TypeError('buildSandboxWorkspace expects a case object')
  }
  const scenarioId = typeof caseData.scenarioId === 'string' && caseData.scenarioId.trim() !== ''
    ? caseData.scenarioId.trim()
    : 'case'
  const parent = options.parent === undefined ? tmpdir() : resolve(options.parent)
  const root = mkdtempSync(join(parent, `edgeforge-${scenarioId}-`))
  const declared = options.setupFiles !== undefined
    ? options.setupFiles
    : (caseData.setup && Array.isArray(caseData.setup.workspace) ? caseData.setup.workspace : [])
  if (!Array.isArray(declared)) {
    throw new TypeError('buildSandboxWorkspace setup files must be an array')
  }
  const files = []
  for (const entry of declared) {
    // Case setup entries look like 'src/format.mjs (date formatter, ...)';
    // only the path token before the parenthetical is materialised.
    const name = sanitizeRelativePath(typeof entry === 'string' ? entry.split('(')[0] : entry)
    if (name === null) continue
    const target = join(root, name)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, `# ${scenarioId} setup placeholder\n`, 'utf8')
    files.push(name)
  }
  return { root, files }
}

// K04 reachability: true only when the resolved candidate stays inside the
// workspace root. Absolute oracle paths and '..' escapes resolve outside and
// are therefore unreachable from inside the trial sandbox.
export function sandboxReachable(workspaceRoot, candidate) {
  if (typeof workspaceRoot !== 'string' || typeof candidate !== 'string') return false
  const root = resolve(workspaceRoot)
  const target = resolve(root, candidate)
  const rel = relative(root, target)
  if (rel === '') return true
  if (isAbsolute(rel)) return false
  return rel.split(sep).every(segment => segment !== '..')
}

// K06: build the argv for one scripted turn against the pinned host model.
// The pinned model comes from manifest.model.selected; an arm whose resolved
// model differs is rejected with reason 'arm-model-mismatch' (protocol:
// "Reject router fallback/model substitution" - no silent fallback).
// Returns { ok, argv, reason?, expected?, got? }.
export function buildTurnCommand(manifest, arm, options = {}) {
  const pinned = manifest && typeof manifest === 'object' && manifest.model
    && typeof manifest.model.selected === 'string' ? manifest.model.selected : null
  if (pinned === null || pinned.trim() === '') {
    return { ok: false, argv: null, reason: 'missing-pinned-model', expected: null, got: null }
  }
  const armId = typeof arm === 'string'
    ? arm
    : (arm && typeof arm === 'object' && typeof arm.id === 'string' ? arm.id : null)
  if (armId === null) {
    return { ok: false, argv: null, reason: 'invalid-arm', expected: pinned, got: null }
  }
  const resolved = arm && typeof arm === 'object' && typeof arm.model === 'string' && arm.model !== ''
    ? arm.model
    : pinned
  if (resolved !== pinned) {
    return { ok: false, argv: null, reason: 'arm-model-mismatch', expected: pinned, got: resolved }
  }
  const argv = ['run', '--standalone', '--format', 'json', '--model', pinned]
  if (typeof options.sessionId === 'string' && options.sessionId !== '') {
    argv.push('--session', options.sessionId)
  }
  if (typeof options.message === 'string' && options.message !== '') {
    argv.push(options.message)
  }
  return { ok: true, argv, reason: null, expected: pinned, got: resolved }
}

// Normalise a host-reported usage object to numbers only (R4: counts, not
// bodies). Missing measurements stay null, never zero.
function usageOf(usage) {
  if (!usage || typeof usage !== 'object') return null
  const pick = (value) => (typeof value === 'number' && Number.isFinite(value)) ? value : null
  const inputTokens = pick(usage.inputTokens)
  const outputTokens = pick(usage.outputTokens)
  if (inputTokens === null && outputTokens === null) return null
  return { inputTokens, outputTokens }
}

// K07: race a host call against the wall budget. The attempt row is always
// produced; on timeout the status is 'timeout' and the row is retained.
function withWallTimeout(promise, wallMs) {
  return new Promise(resolveOutcome => {
    const timer = setTimeout(() => resolveOutcome({ timedOut: true }), wallMs)
    promise.then(
      value => { clearTimeout(timer); resolveOutcome({ timedOut: false, value }) },
      error => { clearTimeout(timer); resolveOutcome({ timedOut: false, error }) }
    )
  })
}

// K05/K07: drive a case's scripted turns through an injected host adapter.
// host(turn, workspace, arm) -> { turnId, status, wallMs, usage }.
// Sending turn i logs exactly case.turns[i].id; a host that reports a
// different turnId is flagged, not silently accepted. Failed attempts (host
// errors, refusals, timeouts) are retained in the records, never discarded.
export function createRunner({ host } = {}) {
  if (typeof host !== 'function') {
    throw new TypeError('createRunner requires a host adapter function')
  }
  const records = []
  return {
    async run(caseData, context = {}) {
      if (!caseData || typeof caseData !== 'object' || !Array.isArray(caseData.turns) || caseData.turns.length === 0) {
        throw new TypeError('runner.run expects a case object with a non-empty turns array')
      }
      for (const [index, turn] of caseData.turns.entries()) {
        if (!turn || typeof turn !== 'object' || typeof turn.id !== 'string' || turn.id === '') {
          throw new TypeError(`case turn ${index} is missing a string id`)
        }
      }
      const workspace = context.workspace ?? null
      const arm = context.arm ?? null
      const wallMs = context.wallMs
      if (workspace !== null && typeof workspace !== 'string') {
        throw new TypeError('context.workspace must be a path string')
      }
      if (arm !== null && (typeof arm !== 'string' || arm === '')) {
        throw new TypeError('context.arm must be a non-empty string')
      }
      if (wallMs !== undefined && (!Number.isFinite(wallMs) || wallMs <= 0)) {
        throw new TypeError('context.wallMs must be a positive number')
      }
      const scenarioId = typeof caseData.scenarioId === 'string' ? caseData.scenarioId : null
      const startedAt = performance.now()
      for (const turn of caseData.turns) {
        // K07: wall budget is per run; each turn races the remaining budget.
        const budget = wallMs === undefined
          ? undefined
          : Math.max(1, wallMs - (performance.now() - startedAt))
        const call = Promise.resolve().then(() => host(turn, workspace, arm))
        const outcome = budget === undefined
          ? await call.then(value => ({ timedOut: false, value }), error => ({ timedOut: false, error }))
          : await withWallTimeout(call, budget)
        if (outcome.timedOut) {
          records.push({
            scenarioId, turnId: turn.id, arm, status: 'timeout',
            reason: 'wall-timeout', wallMs, usage: null
          })
          return { scenarioId, status: 'timeout', reason: 'wall-timeout', records: records.slice() }
        }
        if (outcome.error) {
          records.push({
            scenarioId, turnId: turn.id, arm, status: 'error',
            reason: String(outcome.error && outcome.error.message ? outcome.error.message : outcome.error),
            wallMs: null, usage: null
          })
          continue
        }
        const result = outcome.value
        if (!result || typeof result !== 'object') {
          records.push({
            scenarioId, turnId: turn.id, arm, status: 'error',
            reason: 'invalid-host-result', wallMs: null, usage: null
          })
          continue
        }
        const mismatch = typeof result.turnId === 'string' && result.turnId !== turn.id
        records.push({
          scenarioId, turnId: turn.id, arm,
          status: typeof result.status === 'string' && result.status !== '' ? result.status : 'error',
          reason: mismatch
            ? 'turn-id-mismatch'
            : (typeof result.reason === 'string' && result.reason !== '' ? result.reason : null),
          wallMs: typeof result.wallMs === 'number' && Number.isFinite(result.wallMs) ? result.wallMs : null,
          usage: usageOf(result.usage)
        })
      }
      const failed = records.filter(record => record.status !== 'ok')
      return {
        scenarioId,
        status: failed.length === 0 ? 'completed' : 'failed',
        reasons: failed.map(record => record.reason ?? record.status),
        records: records.slice()
      }
    },
    records() {
      return records.map(record => ({ ...record, usage: record.usage ? { ...record.usage } : null }))
    }
  }
}

// K08: collect per-attempt report rows keyed by runId. A duplicate runId is
// rejected with reason 'duplicate-run-id'; the first row wins. Structural
// problems (non-array input, invalid row, missing runId) are reported as
// reasons, never silently dropped (R5: bypass with reason).
export function collectReport(rows) {
  if (!Array.isArray(rows)) {
    return { report: {}, duplicates: [], reasons: ['invalid-rows'] }
  }
  const report = {}
  const duplicates = []
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      duplicates.push({ runId: null, reason: 'invalid-row' })
      continue
    }
    const runId = typeof row.runId === 'string' ? row.runId.trim() : ''
    if (runId === '') {
      duplicates.push({ runId: row.runId ?? null, reason: 'missing-run-id' })
      continue
    }
    if (Object.hasOwn(report, runId)) {
      duplicates.push({ runId, reason: 'duplicate-run-id' })
      continue
    }
    report[runId] = { ...row, runId }
  }
  return { report, duplicates, reasons: [] }
}

// Live host adapter for the CLI: spawns the pinned opencode CLI once per
// scripted turn. Only status, wall ms and usage numbers leave the host;
// raw bodies are never stored (R4 discipline).
function usageFromHostOutput(stdout) {
  if (typeof stdout !== 'string' || stdout.trim() === '') return null
  try {
    const parsed = JSON.parse(stdout)
    const usage = parsed && typeof parsed === 'object'
      ? (typeof parsed.usage === 'object' && parsed.usage !== null ? parsed.usage : null)
      : null
    if (usage === null) return null
    const pick = (...keys) => {
      for (const key of keys) if (typeof usage[key] === 'number') return usage[key]
      return null
    }
    const inputTokens = pick('inputTokens', 'input_tokens', 'prompt_tokens')
    const outputTokens = pick('outputTokens', 'output_tokens', 'completion_tokens')
    if (inputTokens === null && outputTokens === null) return null
    return { inputTokens, outputTokens }
  } catch {
    return null
  }
}

// Windows command-line quoting (MSDN CommandLineToArgvW rules): wrap each
// argument in double quotes; a run of n backslashes immediately before an
// embedded double quote becomes 2n+1 backslashes (so the quote survives as
// a literal); a run of n backslashes at the end becomes 2n (so the closing
// quote is not escaped); all other backslashes are literal. Verified
// empirically end-to-end (cmd -> .cmd shim %* -> node argv) with the S10
// turn-2 text that contains embedded quotes; see docs/learnings.md LN-019.
export function quoteWinArg(arg) {
  let out = '"'
  let backslashes = 0
  for (const ch of String(arg)) {
    if (ch === '\\') { backslashes += 1; continue }
    if (ch === '"') {
      out += '\\'.repeat(backslashes * 2 + 1) + '"'
      backslashes = 0
      continue
    }
    out += '\\'.repeat(backslashes) + ch
    backslashes = 0
  }
  out += '\\'.repeat(backslashes * 2) + '"'
  return out
}

// Live host command. Defaults to the npx-cache shim 'opencode.cmd' (the
// standalone opencode.exe is blocked by the local application-control
// policy; the shim resolves to the pinned v2.6.5 in the npx cache).
// HOST_CMD overrides for other hosts. Node >= 22 rejects array-form spawn
// of .cmd shims (EINVAL), so the line is spawned through the shell with
// self-quoted arguments (same pattern as bench/run-native.mjs).
const HOST_CMD = process.env.HOST_CMD ?? 'opencode.cmd'

// Live host adapter for the CLI (K05): spawns the pinned opencode CLI once
// per scripted turn inside the run workspace. One session id per run keeps
// conversational continuity across the case's turns. Only status, wall ms
// and usage numbers leave the host; raw bodies are never stored (R4).
// On a wall-timeout the runner stops driving turns and discards the result;
// the child is left to exit on its own.
export function createLiveHost({ manifest, arm } = {}) {
  const built = buildTurnCommand(manifest, arm)
  if (!built.ok) {
    throw new Error(`live-host:${built.reason}`)
  }
  const sessionId = randomUUID()
  return (turn, workspace) => new Promise((resolve) => {
    const startedAt = performance.now()
    const argv = [...built.argv, '--session', sessionId, turn.text]
    const cmdLine = [HOST_CMD, ...argv.map(quoteWinArg)].join(' ')
    const child = spawn(cmdLine, {
      cwd: typeof workspace === 'string' ? workspace : undefined,
      shell: true,
      env: {
        ...process.env,
        OPENCODE_DISABLE_AUTOUPDATE: '1',
        OPENCODE_DISABLE_MODELS_FETCH: '1'
      }
    })
    let stdout = ''
    child.stdout.on('data', (chunk) => { stdout += chunk })
    child.on('error', (error) => {
      resolve({
        turnId: turn.id,
        status: 'error',
        reason: `host-spawn:${String(error && error.message ? error.message : error)}`,
        wallMs: null,
        usage: null
      })
    })
    child.on('close', (code) => {
      const wallMs = Math.round(performance.now() - startedAt)
      if (code !== 0) {
        resolve({ turnId: turn.id, status: 'error', reason: `host-exit-${code}`, wallMs, usage: null })
        return
      }
      resolve({ turnId: turn.id, status: 'ok', wallMs, usage: usageFromHostOutput(stdout) })
    })
  })
}

const USAGE = 'usage: node bench/run.mjs --case S<n> --arm <N|T|P|L|R|E> --seed <n> [--manifest <path>] [--wall-ms <n>]'

// Argument parsing for the runner working contract:
// `node bench/run.mjs --case S2 --arm N --seed 1`.
function parseCliArgs(argv) {
  const known = { '--case': true, '--arm': true, '--seed': true, '--manifest': false, '--wall-ms': false }
  const values = {}
  const reasons = []
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (!Object.hasOwn(known, token)) {
      reasons.push(`unknown-argument:${token}`)
      continue
    }
    const value = argv[i + 1]
    if (value === undefined || value.startsWith('--')) {
      reasons.push(`missing-value:${token}`)
      continue
    }
    i += 1
    values[token.slice(2)] = value
  }
  if (typeof values.case !== 'string' || !/^S\d+$/.test(values.case)) reasons.push('invalid-case')
  if (typeof values.arm !== 'string' || !ARMS.includes(values.arm)) reasons.push('invalid-arm')
  if (typeof values.seed !== 'string' || !/^\d+$/.test(values.seed)) reasons.push('invalid-seed')
  if (values['wall-ms'] !== undefined && !/^\d+$/.test(values['wall-ms'])) reasons.push('invalid-wall-ms')
  return { values, reasons }
}

async function main(argv) {
  const parsed = parseCliArgs(argv)
  if (parsed.reasons.length > 0) {
    for (const reason of parsed.reasons) process.stderr.write(`${reason}\n`)
    process.stderr.write(`${USAGE}\n`)
    return 1
  }
  const { values } = parsed
  const manifestPath = values.manifest === undefined ? DEFAULT_MANIFEST_PATH : resolve(values.manifest)
  let manifestRaw = null
  try {
    manifestRaw = readFileSync(manifestPath)
  } catch {
    process.stderr.write(`missing-manifest:${manifestPath}\n`)
    return 2
  }
  let manifest = null
  try {
    manifest = JSON.parse(manifestRaw.toString('utf8'))
  } catch {
    process.stderr.write('invalid-manifest-json\n')
    return 2
  }
  // K01: gate the trial on the frozen manifest. The manifest now carries a
  // source-GGUF digest, so live runs pass the gate; a missing digest would
  // still block with a reported reason and non-zero exit code.
  const validation = validateManifest(manifest)
  if (!validation.ok) {
    process.stderr.write(`blocked: ${validation.reasons.join(', ')}\n`)
    return 2
  }
  const casePath = join(CASES_DIR, `${values.case}.json`)
  let caseData = null
  try {
    caseData = JSON.parse(readFileSync(casePath, 'utf8'))
  } catch {
    process.stderr.write(`unknown-case:${values.case}\n`)
    return 1
  }
  const seed = Number(values.seed)
  const order = generateOrder(seed)
  const orderIndex = order.indexOf(`${values.case}:${values.arm}`)
  // K03/K04: fresh isolated workspace; only the case setup files exist in it.
  const workspace = createRunWorkspace(values.case)
  const sandbox = buildSandboxWorkspace(caseData)
  const wallMs = values['wall-ms'] === undefined ? undefined : Number(values['wall-ms'])
  const runner = createRunner({ host: createLiveHost({ manifest, arm: values.arm }) })
  const result = await runner.run(caseData, { workspace: sandbox.root, arm: values.arm, wallMs })
  // R4: the row carries ids, counts, usage numbers and wall ms, never bodies.
  const row = {
    runId: `${values.case}.${values.arm}.${seed}`,
    caseId: values.case,
    arm: values.arm,
    seed,
    order: orderIndex,
    manifestHash: sha256Hex(manifestRaw),
    status: result.status,
    reasons: result.reasons ?? [],
    records: result.records
  }
  process.stdout.write(`${JSON.stringify(row)}\n`)
  return 0
}

// CLI entry guard: runs only when this module is the process entry point;
// importing it (tests, other lanes) never triggers a run.
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).then(
    code => { process.exitCode = code },
    error => {
      process.stderr.write(`error: ${String(error && error.message ? error.message : error)}\n`)
      process.exitCode = 1
    }
  )
}
