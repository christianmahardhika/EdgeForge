#!/usr/bin/env node
import {createHash} from 'node:crypto'
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {createInterface} from 'node:readline/promises'
import {stdin, stdout} from 'node:process'

export const CONSENT_STATEMENT =
  'I consent to share anonymized token usage, latency, and pass/fail benchmark metrics (no prompts, code, file paths, or secrets) to EdgeForge analyze-data.'

const SECRET_OR_PII_PATTERN =
  /(sk-[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9]{10,}|Bearer\s+[A-Za-z0-9._-]+|api[_-]?key\s*[:=]|password\s*[:=]|\/home\/[^/\s]+|[A-Za-z]:\\Users\\[^\\\s]+|\.env(\b|\.))/i

const ALLOWED_ARMS = new Set(['native', 'ordinary-notes', 'edgeforge-brief', 'edgeforge-cmp'])

function assertCleanString(value, field, maxLen = 96) {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLen) {
    throw new Error(`invalid-${field}`)
  }
  if (SECRET_OR_PII_PATTERN.test(value) || /[\r\n\x00-\x1f]/.test(value)) {
    throw new Error(`unsafe-${field}`)
  }
  return value.trim()
}

function assertNonNegInt(value, field) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`invalid-${field}`)
  }
  return value
}

export function sanitizeSubmission(raw, {consentConfirmed = false, now = new Date()} = {}) {
  if (consentConfirmed !== true) {
    throw new Error('consent-required')
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('invalid-submission')
  }

  const arm = assertCleanString(raw.arm, 'arm', 32)
  if (!ALLOWED_ARMS.has(arm)) throw new Error('invalid-arm')

  const scenario = assertCleanString(raw.scenario, 'scenario', 48)
  const host = assertCleanString(raw.host ?? 'unknown', 'host', 48)
  const model = assertCleanString(raw.model ?? 'unknown', 'model', 96)
  const provider = assertCleanString(raw.provider ?? 'unknown', 'provider', 48)
  const os = assertCleanString(raw.os ?? process.platform, 'os', 32)
  const nodeVersion = assertCleanString(raw.nodeVersion ?? process.version, 'nodeVersion', 32)

  const inputTokens = assertNonNegInt(raw.inputTokens, 'inputTokens')
  const outputTokens = assertNonNegInt(raw.outputTokens, 'outputTokens')
  const totalTokens = raw.totalTokens !== undefined
    ? assertNonNegInt(raw.totalTokens, 'totalTokens')
    : inputTokens + outputTokens
  const latencyMs = assertNonNegInt(raw.latencyMs, 'latencyMs')
  if (typeof raw.passed !== 'boolean') throw new Error('invalid-passed')

  const core = {
    schemaVersion: '1.0.0',
    environment: {os, nodeVersion, host, model, provider},
    metrics: {scenario, arm, inputTokens, outputTokens, totalTokens, latencyMs, passed: raw.passed}
  }
  const payloadSha256 = createHash('sha256').update(JSON.stringify(core)).digest('hex')

  return {
    ...core,
    submittedAt: now.toISOString().slice(0, 10),
    consent: {
      confirmed: true,
      statement: CONSENT_STATEMENT
    },
    payloadSha256
  }
}

export async function runCli(argv = process.argv.slice(2), {ask = null} = {}) {
  const args = new Map()
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--dry-run' || a === '--consent') {
      args.set(a, true)
    } else if (a.startsWith('--') && i + 1 < argv.length) {
      args.set(a, argv[++i])
    }
  }
  const inputPath = args.get('--input')
  if (!inputPath) {
    throw new Error('usage: node bench/contribute-result.mjs --input <metrics.json> [--out <submission.json>] [--dry-run] [--consent]')
  }
  const raw = JSON.parse(readFileSync(inputPath, 'utf8'))
  const preview = sanitizeSubmission(raw, {consentConfirmed: true})
  const formatted = JSON.stringify(preview, null, 2) + '\n'

  if (args.get('--dry-run')) {
    return {written: false, preview, formatted}
  }

  let confirmed = args.get('--consent') === true
  if (!confirmed) {
    if (ask) {
      confirmed = (await ask(formatted)) === 'YES'
    } else {
      const rl = createInterface({input: stdin, output: stdout})
      try {
        stdout.write('\n--- Allowlisted Non-Secret Submission Preview ---\n')
        stdout.write(formatted)
        stdout.write(`\n${CONSENT_STATEMENT}\n`)
        const answer = await rl.question('Type YES to write sanitized submission file (anything else cancels): ')
        confirmed = answer.trim() === 'YES'
      } finally {
        rl.close()
      }
    }
  }

  if (!confirmed) {
    return {written: false, cancelled: true, preview}
  }

  const outPath = args.get('--out') ?? join('bench', 'out', `submission-${preview.payloadSha256.slice(0, 12)}.json`)
  mkdirSync(dirname(outPath), {recursive: true})
  writeFileSync(outPath, formatted, 'utf8')
  return {written: true, outPath, preview}
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli().then(res => {
    if (res.written) {
      console.log(`Saved sanitized submission to ${res.outPath}`)
      console.log('Next: fork christianmahardhika/EdgeForge, copy file to submissions/ on branch analyze-data, and open a PR.')
    } else if (res.cancelled) {
      console.log('Cancelled by user. Nothing was written or sent.')
      process.exitCode = 1
    } else {
      console.log(res.formatted)
    }
  }).catch(err => {
    console.error(err.message)
    process.exitCode = 1
  })
}
