// bench/strata-qwen4.test.mjs
// Regression guard for the rewritten Strata campaign runner.
//
// These tests are the reason the rewrite exists: the original runner graded a
// fully compliant H1 answer FAIL, could never pass H5, and reported H2 format
// compliance as a reasoning result. Every assertion below fails on the old
// harness and passes on the new one. Fully offline: no server, no network.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const runner = join(repoRoot, 'bench', 'run-strata-qwen4.mjs')

const run = (...args) => spawnSync(process.execPath, [runner, ...args], {
  encoding: 'utf8', cwd: repoRoot, env: { ...process.env, BENCH_HYPOTHESES: '', BENCH_H1_BLIND_ONLY: '' },
})

// R01: the self-check covers every defect and must pass with no failures.
test('R01 --dry reports all harness checks passing', () => {
  const r = run('--dry')
  assert.equal(r.status, 0, r.stderr || r.stdout)
  assert.match(r.stdout, /^ok {4}D1 flat artifact with correct firstReturn grades PASS$/m)
  assert.match(r.stdout, /^ok {4}D1 nested \{returns,artifact\} still grades PASS$/m)
  assert.match(r.stdout, /^ok {4}D1 wrong firstReturn grades FAIL$/m)
  assert.match(r.stdout, /^ok {4}D2 a perfect H5 chain grades PASS$/m)
  assert.match(r.stdout, /^ok {4}D2 a broken H5 final grades FAIL$/m)
  assert.match(r.stdout, /^ok {4}D3 model answer without `tasks` is still gradable$/m)
  assert.match(r.stdout, /^ok {4}D4 H2 compliant answer grades PASS$/m)
  assert.doesNotMatch(r.stdout, /^FAIL/m)
  const m = r.stdout.match(/(\d+)\/(\d+) harness checks passed/)
  assert.ok(m, 'summary line missing')
  assert.equal(m[1], m[2], `only ${m[1]}/${m[2]} harness checks passed`)
})

// R02: the oracle is not loosened. A wrong answer must still fail, in every
// hypothesis that can fail. If this breaks, the "fix" broke the measurement.
test('R02 the dry self-check still proves FAIL is reachable', () => {
  const r = run('--dry')
  assert.equal(r.status, 0)
  // Each D1/D2/D4 pair above is PASS+FAIL; assert the FAIL halves explicitly.
  for (const name of ['D1 wrong firstReturn grades FAIL', 'D1 wrong uiTime grades FAIL (oracle still strict)', 'D2 a broken H5 final grades FAIL', 'D4 H2 wrong cause grades FAIL (with correct probe+observed)']) {
    assert.ok(r.stdout.includes(`ok    ${name}`), `missing FAIL-side check: ${name}`)
  }
})

// R03: H1 leakage is measured per arm and per position, and only last-k@early
// is genuinely blind. This is what makes H1 cells classifiable as unmeasurable.
test('R03 --leaks marks exactly last-k@early as blind', () => {
  const r = run('--leaks')
  assert.equal(r.status, 0, r.stderr)
  const lines = r.stdout.trim().split('\n')
  assert.equal(lines.length, 8, `expected 8 H1 arm/position rows, got ${lines.length}`)
  const blind = lines.filter(l => l.endsWith('false'))
  assert.equal(blind.length, 1, `expected 1 blind row, got ${blind.length}`)
  assert.match(blind[0], /last-k \(early\)/)
  assert.equal(lines.filter(l => l.endsWith('true')).length, 7)
})

// R04: --plan is offline, prints the digest, and honours the subset + blind filter.
test('R04 --plan respects hypothesis subset and blind-only H1 filter', () => {
  const all = run('--plan')
  assert.equal(all.status, 0, all.stderr)
  const full = JSON.parse(all.stdout)
  assert.equal(full.cells, 35)
  assert.match(full.manifestDigest, /^[a-f0-9]{64}$/)
  assert.equal(full.replicates, 1)

  const env = { ...process.env, BENCH_HYPOTHESES: 'H1', BENCH_REPLICATES: '3' }
  const h1 = spawnSync(process.execPath, [runner, '--plan'], { encoding: 'utf8', cwd: repoRoot, env })
  assert.equal(h1.status, 0, h1.stderr)
  const h1plan = JSON.parse(h1.stdout)
  assert.equal(h1plan.cells, 12) // 4 arms x 3 replicates

  const blind = spawnSync(process.execPath, [runner, '--plan'], {
    encoding: 'utf8', cwd: repoRoot, env: { ...env, BENCH_H1_BLIND_ONLY: '1' },
  })
  assert.equal(blind.status, 0, blind.stderr)
  const blindPlan = JSON.parse(blind.stdout)
  assert.equal(blindPlan.cells, 3) // 1 blind arm x 3 replicates
  assert.notEqual(blindPlan.manifestDigest, h1plan.manifestDigest)
})

// R05: an unusable endpoint fails fast with a legible reason, never silently.
test('R05 run against a dead endpoint fails with the pinned-model reason', () => {
  const r = spawnSync(process.execPath, [runner, join('/', 'tmp', 'edgeforge-r05', 'state.json')], {
    encoding: 'utf8', cwd: repoRoot, timeout: 60000,
    env: { ...process.env, STRATA_ENDPOINT: 'http://127.0.0.1:9/v1', BENCH_HYPOTHESES: 'H9', BENCH_REPLICATES: '1' },
  })
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /error: /)
})

// R06: a non-loopback endpoint is rejected before any request is made.
test('R06 a non-loopback endpoint is rejected outright', () => {
  const r = spawnSync(process.execPath, [runner, join('/', 'tmp', 'edgeforge-r06', 'state.json')], {
    encoding: 'utf8', cwd: repoRoot, timeout: 60000,
    env: { ...process.env, STRATA_ENDPOINT: 'http://10.0.0.5:8080/v1', BENCH_HYPOTHESES: 'H9' },
  })
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /invalid loopback/)
})

// R07: the runner never persists raw prompt bodies or raw model content.
test('R07 sanitized records carry no raw prompt or content', () => {
  const src = readFileSync(runner, 'utf8')
  const keys = src.match(/const SANITIZE_KEYS = \[([\s\S]*?)\]/)
  assert.ok(keys, 'SANITIZE_KEYS not found')
  for (const forbidden of ["'content'", "'prompt'", "'messages'"]) {
    assert.ok(!keys[1].includes(forbidden), `sanitize allowlist leaks ${forbidden}`)
  }
  assert.ok(keys[1].includes("'grade'"), 'graded detail must be persisted')
  assert.ok(keys[1].includes("'fixtureLeak'"), 'leak flag must be persisted')
})
