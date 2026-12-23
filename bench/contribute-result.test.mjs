import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {runCli, sanitizeSubmission} from './contribute-result.mjs'

const VALID_RAW = {
  scenario: 'S2-task-switch',
  arm: 'edgeforge-brief',
  host: 'opencode',
  model: 'codex/gpt-6-luna-low',
  provider: 'custom',
  os: 'linux',
  nodeVersion: 'v22.22.2',
  inputTokens: 1200,
  outputTokens: 340,
  latencyMs: 1450,
  passed: true,
  rawPrompt: 'MUST BE DROPPED',
  secretPath: '/home/alice/.env'
}

test('sanitizeSubmission requires explicit consent and drops non-allowlisted fields', () => {
  assert.throws(() => sanitizeSubmission(VALID_RAW, {consentConfirmed: false}), /consent-required/)
  const out = sanitizeSubmission(VALID_RAW, {consentConfirmed: true, now: new Date('2026-12-23T00:00:00Z')})
  assert.equal(out.schemaVersion, '1.0.0')
  assert.equal(out.submittedAt, '2026-12-23')
  assert.equal(out.consent.confirmed, true)
  assert.equal(out.metrics.totalTokens, 1540)
  assert.equal('rawPrompt' in out, false)
  assert.equal('secretPath' in out, false)
  assert.match(out.payloadSha256, /^[a-f0-9]{64}$/)
})

test('sanitizeSubmission rejects secrets or home paths in allowlisted fields', () => {
  assert.throws(
    () => sanitizeSubmission({...VALID_RAW, model: 'sk-1234567890abcdef'}, {consentConfirmed: true}),
    /unsafe-model/
  )
  assert.throws(
    () => sanitizeSubmission({...VALID_RAW, host: '/home/ctianm/app'}, {consentConfirmed: true}),
    /unsafe-host/
  )
  assert.throws(
    () => sanitizeSubmission({...VALID_RAW, arm: 'unknown-arm'}, {consentConfirmed: true}),
    /invalid-arm/
  )
})

test('runCli cancels when consent is declined and writes sanitized JSON when confirmed', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'ef-contrib-'))
  t.after(() => rmSync(dir, {recursive: true, force: true}))
  const inFile = join(dir, 'raw.json')
  const outFile = join(dir, 'sub.json')
  writeFileSync(inFile, JSON.stringify(VALID_RAW), 'utf8')

  const declined = await runCli(['--input', inFile, '--out', outFile], {ask: async () => 'no'})
  assert.equal(declined.written, false)
  assert.equal(declined.cancelled, true)

  const accepted = await runCli(['--input', inFile, '--out', outFile], {ask: async () => 'YES'})
  assert.equal(accepted.written, true)
  const saved = JSON.parse(readFileSync(outFile, 'utf8'))
  assert.equal(saved.metrics.inputTokens, 1200)
  assert.equal('rawPrompt' in saved, false)
})
