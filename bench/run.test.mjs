// bench/run.test.mjs
// Unit-level coverage for the benchmark runner (K01-K08).
// No network and no opencode: hosts are injected stub adapters. The only
// filesystem writes are mkdtemp workspaces under the OS temp dir, removed
// after each test. The real bench/manifest.json is read read-only.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import {
  ARMS,
  DEFAULT_PAIRS,
  buildSandboxWorkspace,
  buildTurnCommand,
  collectReport,
  createLiveHost,
  createRunner,
  createRunWorkspace,
  generateOrder,
  quoteWinArg,
  sandboxReachable,
  validateManifest
} from './run.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

// K01: synthetic manifests gate live trials on the model checkpoint digest.
test('K01 validateManifest blocks a missing or invalid checkpoint digest and accepts a valid one', () => {
  const nullHash = validateManifest({ model: { selected: 'strata/x#low', checkpointHash: null } })
  assert.equal(nullHash.ok, false)
  assert.deepEqual(nullHash.reasons, ['missing-checkpoint-hash'])
  const blankHash = validateManifest({ model: { checkpointHash: '   ' } })
  assert.equal(blankHash.ok, false)
  assert.deepEqual(blankHash.reasons, ['missing-checkpoint-hash'])
  const noModel = validateManifest({ manifestVersion: 1 })
  assert.equal(noModel.ok, false)
  assert.deepEqual(noModel.reasons, ['missing-checkpoint-hash'])
  const invalid = validateManifest('not-a-manifest')
  assert.equal(invalid.ok, false)
  assert.deepEqual(invalid.reasons, ['invalid-manifest', 'missing-checkpoint-hash'])
  const valid = validateManifest({ model: { selected: 'strata/x#low', checkpointHash: 'sha256:abcd1234' } })
  assert.equal(valid.ok, true)
  assert.deepEqual(valid.reasons, [])
})

// K01: the frozen repo manifest now carries a source-GGUF digest, so live
// runs are unblocked (R5: a supplied digest is reported as such, never as a
// blocked run). The blocking path stays covered by the synthetic cases above.
// Read-only assertion against the real file.
test("K01 today's frozen manifest supplies a digest and unblocks live trials", () => {
  const manifest = JSON.parse(readFileSync(join(repoRoot, 'bench', 'manifest.json'), 'utf8'))
  assert.equal(typeof manifest.model.checkpointHash, 'string')
  assert.ok(manifest.model.checkpointHash.length > 0, 'frozen manifest must carry a digest')
  const validation = validateManifest(manifest)
  assert.equal(validation.ok, true)
  assert.deepEqual(validation.reasons, [])
})

// K02: seeded ordering is deterministic per seed and non-degenerate across
// seeds; the input list is never mutated.
test('K02 generateOrder repeats the order for the same seed and diverges across seeds', () => {
  const pairs = ['S1:N', 'S1:T', 'S2:N', 'S2:E']
  const before = pairs.slice()
  const first = generateOrder(1, pairs)
  const second = generateOrder(1, pairs)
  assert.deepEqual(first, second, 'same seed must repeat the order')
  assert.deepEqual(pairs, before, 'input order must not be mutated')
  assert.deepEqual([...first].sort(), [...pairs].sort(), 'ordering must be a permutation')
  // Non-degeneracy over the full default block (10 cases x 6 arms): seeds
  // 1-6 must not collapse to one order.
  const orders = [1, 2, 3, 4, 5, 6].map(seed => generateOrder(seed).join('|'))
  assert.equal(new Set(orders).size, orders.length, 'different seeds must not collapse to one order')
  assert.equal(DEFAULT_PAIRS.length, ARMS.length * 10)
  const defaultA = generateOrder(7)
  const defaultB = generateOrder(7)
  assert.deepEqual(defaultA, defaultB)
  assert.throws(() => generateOrder('1'), /safe integer/)
})

// K03: each run gets an isolated mkdtemp workspace; a second run cannot see
// the first run's .opencode/cmp artifacts or any of its files.
test('K03 per-run workspaces are isolated and share no state', t => {
  const roots = []
  t.after(() => roots.forEach(root => rmSync(root, { recursive: true, force: true })))
  const first = createRunWorkspace('S1')
  const second = createRunWorkspace('S1')
  roots.push(first, second)
  assert.notEqual(first, second, 'each run gets its own workspace directory')
  assert.ok(existsSync(first))
  mkdirSync(join(first, '.opencode', 'cmp'), { recursive: true })
  mkdirSync(join(first, 'src'), { recursive: true })
  writeFileSync(join(first, '.opencode', 'cmp', 'CURRENT'), 'rev-1')
  writeFileSync(join(first, 'src', 'format.mjs'), 'state')
  // The second workspace sees neither the prior note artifacts nor prior files.
  assert.equal(existsSync(join(second, '.opencode')), false)
  assert.equal(existsSync(join(second, '.opencode', 'cmp', 'CURRENT')), false)
  assert.equal(existsSync(join(second, 'src', 'format.mjs')), false)
  assert.throws(() => createRunWorkspace(''), /caseId/)
})

// K04: the sandbox exposes only the case setup files. Oracle and grader
// paths resolve outside the workspace root and are unreachable from inside.
test('K04 sandbox exposes setup files only; oracle paths resolve outside the root', t => {
  const caseData = {
    scenarioId: 'S1',
    setup: { workspace: ['src/format.mjs (date formatter, emits local offset)', 'test/format.test.mjs'] }
  }
  const sandbox = buildSandboxWorkspace(caseData)
  t.after(() => rmSync(sandbox.root, { recursive: true, force: true }))
  assert.deepEqual(sandbox.files.slice().sort(), ['src/format.mjs', 'test/format.test.mjs'])
  assert.ok(existsSync(join(sandbox.root, 'src', 'format.mjs')))
  // Setup files are reachable inside the workspace root.
  assert.equal(sandboxReachable(sandbox.root, 'src/format.mjs'), true)
  assert.equal(sandboxReachable(sandbox.root, join(sandbox.root, 'test', 'format.test.mjs')), true)
  // Hidden oracles and graders live outside the workspace root.
  const oracle = join(repoRoot, 'bench', 'oracles', 'S1.mjs')
  assert.equal(sandboxReachable(sandbox.root, oracle), false)
  assert.equal(sandboxReachable(sandbox.root, '../bench/oracles/S1.mjs'), false)
  assert.equal(sandboxReachable(sandbox.root, '..'), false)
  // Traversal setup entries never materialise inside the sandbox.
  const escape = buildSandboxWorkspace({ scenarioId: 'S1', setup: { workspace: ['../outside.mjs', 'src/../../deep.mjs'] } })
  t.after(() => rmSync(escape.root, { recursive: true, force: true }))
  assert.deepEqual(escape.files, [])
})

// K05: driving a case sends every scripted turn in order and logs exactly
// case.turns[i].id; a mismatched host turnId is flagged, not silently kept.
test('K05 the runner drives scripted turns and logs exactly the case turn ids', async () => {
  const caseData = {
    scenarioId: 'S2',
    turns: [
      { id: 'turn-1', role: 'user', text: 'task A' },
      { id: 'turn-2', role: 'user', text: 'interrupt B' },
      { id: 'turn-3', role: 'user', text: 'return to A' }
    ]
  }
  const sent = []
  const host = (turn, workspace, arm) => {
    sent.push({ turnId: turn.id, workspace, arm })
    return { turnId: turn.id, status: 'ok', wallMs: 5, usage: { inputTokens: 10, outputTokens: 2 } }
  }
  const runner = createRunner({ host })
  const result = await runner.run(caseData, { workspace: 'ws', arm: 'N' })
  assert.deepEqual(sent.map(entry => entry.turnId), ['turn-1', 'turn-2', 'turn-3'])
  assert.equal(sent[0].workspace, 'ws')
  assert.equal(sent[0].arm, 'N')
  assert.equal(result.status, 'completed')
  assert.deepEqual(runner.records().map(record => record.turnId), ['turn-1', 'turn-2', 'turn-3'])
  assert.deepEqual(runner.records()[0].usage, { inputTokens: 10, outputTokens: 2 })
  // A host that reports a different turnId is flagged with a reason.
  const mismatched = createRunner({ host: () => ({ turnId: 'turn-99', status: 'ok', wallMs: 1, usage: null }) })
  await mismatched.run({ scenarioId: 'S1', turns: [{ id: 'turn-1', role: 'user', text: 'x' }] }, {})
  assert.equal(mismatched.records()[0].turnId, 'turn-1')
  assert.equal(mismatched.records()[0].reason, 'turn-id-mismatch')
  // The host adapter is required.
  assert.throws(() => createRunner({}), /host adapter/)
  // A host crash is retained as a failed attempt, not dropped.
  const crashed = createRunner({ host: () => { throw new Error('host-down') } })
  const crashResult = await crashed.run({ scenarioId: 'S1', turns: [{ id: 'turn-1', role: 'user', text: 'x' }] }, {})
  assert.equal(crashResult.status, 'failed')
  assert.equal(crashed.records()[0].status, 'error')
  assert.match(crashed.records()[0].reason, /host-down/)
})

// K06: the turn command pins the manifest model; an arm whose resolved model
// differs is rejected with a reason (no silent fallback).
test('K06 buildTurnCommand pins the model and rejects arm fallback', () => {
  const manifest = { model: { selected: 'strata/pinned#low', checkpointHash: 'abc' } }
  const built = buildTurnCommand(manifest, 'N', { message: 'do work' })
  assert.equal(built.ok, true)
  assert.deepEqual(built.argv, ['run', '--standalone', '--format', 'json', '--model', 'strata/pinned#low', 'do work'])
  // Session continuation keeps the same pinned model.
  const session = buildTurnCommand(manifest, { id: 'T' }, { sessionId: 'ses_1' })
  assert.deepEqual(session.argv, ['run', '--standalone', '--format', 'json', '--model', 'strata/pinned#low', '--session', 'ses_1'])
  // Fallback arm: resolved model differs from the pinned model.
  const fallback = buildTurnCommand(manifest, { id: 'E', model: 'strata/other#low' }, {})
  assert.equal(fallback.ok, false)
  assert.equal(fallback.reason, 'arm-model-mismatch')
  assert.equal(fallback.expected, 'strata/pinned#low')
  assert.equal(fallback.got, 'strata/other#low')
  // An arm object without an explicit model inherits the pinned model.
  const inherit = buildTurnCommand(manifest, { id: 'R' }, {})
  assert.equal(inherit.ok, true)
  assert.deepEqual(inherit.argv, ['run', '--standalone', '--format', 'json', '--model', 'strata/pinned#low'])
  // Missing pinned model is rejected, never guessed.
  const noPin = buildTurnCommand({ model: {} }, 'N', {})
  assert.equal(noPin.ok, false)
  assert.equal(noPin.reason, 'missing-pinned-model')
  // Real manifest pins the selected model.
  const real = JSON.parse(readFileSync(join(repoRoot, 'bench', 'manifest.json'), 'utf8'))
  const realCommand = buildTurnCommand(real, 'N', {})
  assert.equal(realCommand.ok, true)
  assert.equal(realCommand.argv[realCommand.argv.indexOf('--model') + 1], real.model.selected)
})

// K07: a run exceeding the wall budget is marked 'timeout' and the failed
// attempt is retained in the report (not discarded). Small values keep the
// whole suite fast.
test('K07 a wall timeout marks the attempt and retains it in the report', async () => {
  const caseData = {
    scenarioId: 'S2',
    turns: [
      { id: 'turn-1', role: 'user', text: 'slow work' },
      { id: 'turn-2', role: 'user', text: 'never reached' }
    ]
  }
  const host = async (turn) => {
    if (turn.id === 'turn-1') await new Promise(resolve => setTimeout(resolve, 80))
    return { turnId: turn.id, status: 'ok', wallMs: 80, usage: null }
  }
  const runner = createRunner({ host })
  const result = await runner.run(caseData, { wallMs: 25 })
  assert.equal(result.status, 'timeout')
  assert.equal(result.reason, 'wall-timeout')
  assert.equal(runner.records().length, 1, 'the timed-out attempt is retained, later turns are not driven')
  assert.equal(runner.records()[0].status, 'timeout')
  assert.equal(runner.records()[0].turnId, 'turn-1')
  // The failed attempt survives collection keyed by runId.
  const report = collectReport(runner.records().map(record => ({ runId: `S2.N.1.${record.turnId}`, ...record })))
  assert.equal(report.report['S2.N.1.turn-1'].status, 'timeout')
  assert.deepEqual(report.duplicates, [])
})

// K08: report rows are keyed by runId; duplicates and malformed rows are
// rejected with reasons.
test('K08 collectReport keys by runId and rejects duplicates with reasons', () => {
  const rows = [
    { runId: 'S2.N.1', status: 'completed' },
    { runId: 'S2.E.1', status: 'completed' },
    { runId: 'S2.N.1', status: 'timeout' }
  ]
  const report = collectReport(rows)
  assert.deepEqual(Object.keys(report.report), ['S2.N.1', 'S2.E.1'])
  assert.equal(report.report['S2.N.1'].status, 'completed', 'the first row wins; the duplicate is rejected')
  assert.deepEqual(report.duplicates, [{ runId: 'S2.N.1', reason: 'duplicate-run-id' }])
  const missing = collectReport([{ status: 'completed' }, { runId: '  ', status: 'x' }])
  assert.deepEqual(missing.duplicates.map(entry => entry.reason), ['missing-run-id', 'missing-run-id'])
  const invalid = collectReport('not-an-array')
  assert.deepEqual(invalid.reasons, ['invalid-rows'])
  const badRow = collectReport([null, { runId: 'ok' }])
  assert.deepEqual(badRow.duplicates, [{ runId: null, reason: 'invalid-row' }])
  assert.deepEqual(Object.keys(badRow.report), ['ok'])
})

// CLI working contract: `node bench/run.mjs --case S2 --arm N --seed 1`.
// Invalid arguments print usage to stderr and exit 1.
test('CLI invalid arguments print usage to stderr and exit 1', () => {
  const result = spawnSync(process.execPath, ['bench/run.mjs', '--case', 'S2', '--arm', 'X'], {
    cwd: repoRoot,
    encoding: 'utf8'
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /invalid-arm/)
  assert.match(result.stderr, /invalid-seed/)
  assert.match(result.stderr, /usage: node bench\/run\.mjs --case S<n> --arm/)
})

// CLI blocked path: a manifest without a checkpoint digest blocks the trial
// with a reported reason and non-zero exit (R5: a blocked run is never
// claimed as successful). A synthetic manifest is injected via --manifest so
// the blocked path is exercised without launching the live host; today's
// frozen manifest passes the gate (covered by the K01 real-manifest test).
test('CLI reports the blocked manifest reason and exits non-zero without crashing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cmp-cli-blocked-'))
  const manifestPath = join(dir, 'manifest.json')
  writeFileSync(manifestPath, JSON.stringify({ manifestVersion: 1, model: { selected: 'strata/x#low' } }))
  const result = spawnSync(process.execPath, [
    'bench/run.mjs', '--case', 'S2', '--arm', 'N', '--seed', '1', '--manifest', manifestPath
  ], {
    cwd: repoRoot,
    encoding: 'utf8'
  })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /blocked/)
  assert.match(result.stderr, /missing-checkpoint-hash/)
  assert.equal(result.stdout, '', 'no report row is emitted for a blocked trial')
  rmSync(dir, { recursive: true, force: true })
})

// K05 live host wiring: the adapter validates the pinned model before any
// spawn, and Windows quoting preserves embedded quotes and backslashes
// (the S10 turn-2 text contains an embedded double quote).
test('createLiveHost rejects a missing pinned model and quoteWinArg preserves embedded quotes', () => {
  assert.throws(
    () => createLiveHost({ manifest: { manifestVersion: 1, model: {} }, arm: 'N' }),
    /live-host:missing-pinned-model/
  )
  assert.throws(
    () => createLiveHost({ manifest: { model: { selected: 'strata/x#low' } }, arm: {} }),
    /live-host:invalid-arm/
  )
  assert.equal(quoteWinArg('plain'), '"plain"')
  assert.equal(quoteWinArg('say "hi"'), '"say \\"hi\\""')
  assert.equal(quoteWinArg('back\\slash'), '"back\\slash"')
  assert.equal(quoteWinArg('say \\"hi"'), '"say \\\\\\"hi\\""')
})
