// src/brief.test.mjs
// Unit tests for EF09A: task identity, source scope validation, and pure selection.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildBrief, classifyEvidence, selectScopedReferences} from './brief.mjs'

function validInput(overrides = {}) {
  return {
    projectRoot: '/repo/edgeforge',
    sessionId: 'sess-alpha-1',
    taskId: 'A/export',
    revision: 'r1',
    constraints: [
      {
        id: 'c1',
        projectRoot: '/repo/edgeforge',
        sessionId: 'sess-alpha-1',
        taskId: 'A/export',
        source: 'docs/spec.md#s2',
        text: 'Keep export schema unchanged; timestamps remain UTC.'
      }
    ],
    evidence: [
      {
        id: 'ev1',
        projectRoot: '/repo/edgeforge',
        sessionId: 'sess-alpha-1',
        taskId: 'A/export',
        source: 'src/export.mjs',
        revision: 'r1',
        fingerprint: 'fp-1',
        status: 'current',
        summary: 'Export boundary check passed at r1'
      }
    ],
    pending: [
      {
        id: 'p1',
        projectRoot: '/repo/edgeforge',
        sessionId: 'sess-alpha-1',
        taskId: 'A/export',
        source: 'src/export.test.mjs',
        text: 'Re-run export boundary check before relying on r1 result.'
      }
    ],
    budget: 1200,
    ...overrides
  }
}

test('EF09A: accepts valid project, session, and explicit task scope with zero mutation', () => {
  const input = validInput()
  const snapshot = structuredClone(input)
  const selected = selectScopedReferences(input)
  assert.equal(selected.reason, null)
  assert.equal(selected.evidence.length, 1)
  assert.equal(selected.evidence[0].id, 'ev1')

  const brief = buildBrief(input)
  assert.equal(brief.reason, null)
  assert.equal(typeof brief.text, 'string')
  assert.ok(brief.text.length > 0)
  assert.deepEqual(brief.usedRefs, ['ev1'])
  assert.deepEqual(input, snapshot)
})

test('EF09A: rejects missing or malformed projectRoot, sessionId, or taskId', () => {
  for (const [field, badValue] of [
    ['projectRoot', ''],
    ['projectRoot', '   '],
    ['projectRoot', '/repo/../secret'],
    ['projectRoot', '/repo/\0bad'],
    ['sessionId', ''],
    ['sessionId', null],
    ['sessionId', 'bad session id!'],
    ['sessionId', '../escape'],
    ['taskId', ''],
    ['taskId', undefined],
    ['taskId', 'task\nwith\nnewline'],
    ['taskId', '../other-task']
  ]) {
    const res = buildBrief(validInput({[field]: badValue}))
    assert.equal(res.text, null, `expected bypass for ${field}=${String(badValue)}`)
    assert.ok(typeof res.reason === 'string' && res.reason.length > 0)
    assert.deepEqual(res.usedRefs, [])
  }
})

test('EF09A: rejects cross-session, cross-project, and cross-task references', () => {
  const crossSession = validInput({
    evidence: [
      {...validInput().evidence[0], sessionId: 'sess-beta-2'}
    ]
  })
  const r1 = buildBrief(crossSession)
  assert.equal(r1.text, null)
  assert.equal(r1.reason, 'cross-session')
  assert.deepEqual(r1.usedRefs, [])

  const crossProject = validInput({
    evidence: [
      {...validInput().evidence[0], projectRoot: '/repo/other'}
    ]
  })
  const r2 = buildBrief(crossProject)
  assert.equal(r2.text, null)
  assert.equal(r2.reason, 'cross-project')
  assert.deepEqual(r2.usedRefs, [])

  const crossTask = validInput({
    evidence: [
      {...validInput().evidence[0], taskId: 'B/parser'}
    ]
  })
  const r3 = buildBrief(crossTask)
  assert.equal(r3.text, null)
  assert.equal(r3.reason, 'cross-task')
  assert.deepEqual(r3.usedRefs, [])

  const missingSessionOnRef = validInput({
    evidence: [
      {id: 'ev1', projectRoot: '/repo/edgeforge', taskId: 'A/export', source: 'src/export.mjs'}
    ]
  })
  const r4 = buildBrief(missingSessionOnRef)
  assert.equal(r4.text, null)
  assert.equal(r4.reason, 'cross-session')
})

test('EF09A: rejects unauthorized, linked, secret-bearing, and outside-project sources', () => {
  const unauthorized = validInput({
    evidence: [{...validInput().evidence[0], authorized: false}]
  })
  assert.equal(buildBrief(unauthorized).reason, 'unauthorized-source')

  const linked = validInput({
    evidence: [{...validInput().evidence[0], linked: true}]
  })
  assert.equal(buildBrief(linked).reason, 'linked-path')

  const symlink = validInput({
    evidence: [{...validInput().evidence[0], isSymlink: true}]
  })
  assert.equal(buildBrief(symlink).reason, 'linked-path')

  const secretFlag = validInput({
    evidence: [{...validInput().evidence[0], secret: true}]
  })
  assert.equal(buildBrief(secretFlag).reason, 'secret-bearing')

  const envPath = validInput({
    evidence: [{...validInput().evidence[0], source: '.env.production'}]
  })
  assert.equal(buildBrief(envPath).reason, 'secret-bearing')

  const outsideRoot = validInput({
    evidence: [{...validInput().evidence[0], source: '/etc/passwd'}]
  })
  assert.equal(buildBrief(outsideRoot).reason, 'unauthorized-source')

  const traversal = validInput({
    evidence: [{...validInput().evidence[0], source: '../other-repo/file.mjs'}]
  })
  assert.equal(buildBrief(traversal).reason, 'malformed-reference')
})

test('EF09A: rejects malformed input and malformed references', () => {
  assert.equal(buildBrief(null).reason, 'invalid-input')
  assert.equal(buildBrief([]).reason, 'invalid-input')

  const badEvidenceType = validInput({evidence: 'not-an-array'})
  assert.equal(buildBrief(badEvidenceType).reason, 'malformed-reference')

  const missingId = validInput({
    evidence: [{projectRoot: '/repo/edgeforge', sessionId: 'sess-alpha-1', taskId: 'A/export', source: 'src/a.mjs'}]
  })
  assert.equal(buildBrief(missingId).reason, 'malformed-reference')

  const missingSource = validInput({
    evidence: [{id: 'ev1', projectRoot: '/repo/edgeforge', sessionId: 'sess-alpha-1', taskId: 'A/export', source: ''}]
  })
  assert.equal(buildBrief(missingSource).reason, 'malformed-reference')

  const crossSessionConstraint = validInput({
    constraints: [{...validInput().constraints[0], sessionId: 'sess-other'}]
  })
  assert.equal(buildBrief(crossSessionConstraint).reason, 'cross-session')
})

test('EF09A: src/brief.mjs performs zero I/O', () => {
  const src = readFileSync(new URL('./brief.mjs', import.meta.url), 'utf8')
  assert.doesNotMatch(src, /node:fs|node:child_process|node:http|node:https|node:net|fetch\(/)
})

test('EF09B: classifies verified unchanged evidence (including dependencyScope) as current', () => {
  const input = validInput({
    revision: 'r1',
    dirtyFiles: [],
    currentFingerprints: {
      'src/export.mjs': 'fp-1',
      'src/parser.mjs': 'fp-p1'
    },
    evidence: [
      {
        ...validInput().evidence[0],
        dependencyScope: ['src/export.mjs', 'src/parser.mjs'],
        dependencyFingerprints: {
          'src/export.mjs': 'fp-1',
          'src/parser.mjs': 'fp-p1'
        },
        trusted: true,
        result: 'pass'
      }
    ]
  })
  const classified = classifyEvidence(input)
  assert.equal(classified.reason, null)
  assert.equal(classified.items.length, 1)
  assert.equal(classified.items[0].classification, 'current')
  assert.equal(classified.items[0].isCurrentSuccess, true)

  const brief = buildBrief(input)
  assert.equal(brief.reason, null)
  assert.match(brief.text, /Evidence \(current\):/)
})

test('EF09B: dirty edits mark evidence stale even when Git HEAD revision is unchanged', () => {
  const input = validInput({
    revision: 'r1',
    dirtyFiles: ['src/parser.mjs'],
    currentFingerprints: {
      'src/export.mjs': 'fp-1',
      'src/parser.mjs': 'fp-p1'
    },
    evidence: [
      {
        ...validInput().evidence[0],
        dependencyScope: ['src/export.mjs', 'src/parser.mjs'],
        dependencyFingerprints: {
          'src/export.mjs': 'fp-1',
          'src/parser.mjs': 'fp-p1'
        },
        trusted: true,
        result: 'pass'
      }
    ]
  })
  const classified = classifyEvidence(input)
  assert.equal(classified.items[0].classification, 'stale')
  assert.equal(classified.items[0].classificationReason, 'dirty-edit')
  assert.equal(classified.items[0].isCurrentSuccess, false)

  const brief = buildBrief(input)
  assert.doesNotMatch(brief.text, /\(current\)/)
  assert.match(brief.text, /stale/i)
  assert.match(brief.text, /recheck/i)
})

test('EF09B: changed fingerprint in source or dependencyScope marks evidence stale', () => {
  const input = validInput({
    revision: 'r1',
    currentFingerprints: {
      'src/export.mjs': 'fp-1',
      'src/parser.mjs': 'fp-p2'
    },
    evidence: [
      {
        ...validInput().evidence[0],
        dependencyScope: ['src/export.mjs', 'src/parser.mjs'],
        dependencyFingerprints: {
          'src/export.mjs': 'fp-1',
          'src/parser.mjs': 'fp-p1'
        },
        trusted: true,
        result: 'pass'
      }
    ]
  })
  const classified = classifyEvidence(input)
  assert.equal(classified.items[0].classification, 'stale')
  assert.equal(classified.items[0].classificationReason, 'fingerprint-changed')
  assert.equal(classified.items[0].isCurrentSuccess, false)

  const revChanged = validInput({revision: 'r2'})
  const revClassified = classifyEvidence(revChanged)
  assert.equal(revClassified.items[0].classification, 'stale')
  assert.equal(revClassified.items[0].isCurrentSuccess, false)
})

test('EF09B: unknown scope, unavailable source, and untrusted observations classify as unknown, never current success', () => {
  const unknownScope = validInput({
    evidence: [{...validInput().evidence[0], dependencyScope: []}]
  })
  const c1 = classifyEvidence(unknownScope)
  assert.equal(c1.items[0].classification, 'unknown')
  assert.equal(c1.items[0].isCurrentSuccess, false)
  assert.doesNotMatch(buildBrief(unknownScope).text, /\(current\)/)

  const scopeFlag = validInput({
    evidence: [{...validInput().evidence[0], scopeUnknown: true}]
  })
  assert.equal(classifyEvidence(scopeFlag).items[0].classification, 'unknown')
  assert.equal(classifyEvidence(scopeFlag).items[0].isCurrentSuccess, false)

  const unavailableSource = validInput({
    currentFingerprints: {'src/export.mjs': null}
  })
  assert.equal(classifyEvidence(unavailableSource).items[0].classification, 'unknown')
  assert.equal(classifyEvidence(unavailableSource).items[0].isCurrentSuccess, false)

  const untrustedNote = validInput({
    evidence: [{...validInput().evidence[0], trusted: false, sourceType: 'note'}]
  })
  const c4 = classifyEvidence(untrustedNote)
  assert.equal(c4.items[0].classification, 'unknown')
  assert.equal(c4.items[0].isCurrentSuccess, false)
  assert.doesNotMatch(buildBrief(untrustedNote).text, /\(current\)/)
})

test('EF09B: conflicting facts classify as unknown and never appear as current success', () => {
  const baseEv = validInput().evidence[0]
  const input = validInput({
    evidence: [
      {...baseEv, id: 'ev1', factKey: 'export-utc', result: 'pass', summary: 'Export UTC passed'},
      {...baseEv, id: 'ev2', factKey: 'export-utc', result: 'fail', summary: 'Export UTC failed'}
    ]
  })
  const classified = classifyEvidence(input)
  assert.equal(classified.items.length, 2)
  assert.equal(classified.items[0].classification, 'unknown')
  assert.equal(classified.items[0].classificationReason, 'conflicting-facts')
  assert.equal(classified.items[0].isCurrentSuccess, false)
  assert.equal(classified.items[1].classification, 'unknown')
  assert.equal(classified.items[1].classificationReason, 'conflicting-facts')
  assert.equal(classified.items[1].isCurrentSuccess, false)

  const brief = buildBrief(input)
  assert.doesNotMatch(brief.text, /\(current\)/)
  assert.match(brief.text, /unknown/i)
})

test('EF09B: failed recheck supersedes prior success and never appears as current success', () => {
  const baseEv = validInput().evidence[0]
  const input = validInput({
    evidence: [
      {...baseEv, id: 'ev1', result: 'pass', summary: 'Export boundary check passed at r1'},
      {...baseEv, id: 'ev2', supersedes: 'ev1', isRecheck: true, result: 'fail', summary: 'Recheck failed at r1'}
    ]
  })
  const classified = classifyEvidence(input)
  assert.equal(classified.items[0].isCurrentSuccess, false)
  assert.equal(classified.items[0].classification, 'stale')
  assert.equal(classified.items[0].classificationReason, 'superseded-by-failed-recheck')
  assert.equal(classified.items[1].isCurrentSuccess, false)
  assert.equal(classified.items[1].classification, 'failed')
  assert.equal(classified.items[1].classificationReason, 'recheck-failed')

  const brief = buildBrief(input)
  assert.doesNotMatch(brief.text, /\(current\)/)
  assert.match(brief.text, /failed/i)
})

test('EF09C: bounds output to max 1200 chars even when budget > 1200 and tracks only rendered usedRefs', () => {
  const baseEv = validInput().evidence[0]
  const manyEvidence = Array.from({length: 25}, (_, i) => ({
    ...baseEv,
    id: `ev-${i + 1}`,
    factKey: `fact-${i + 1}`,
    source: `src/mod-${i + 1}.mjs`,
    summary: `Module ${i + 1} boundary verification passed with deterministic hash`
  }))
  const input = validInput({
    budget: 5000,
    evidence: manyEvidence
  })
  const brief = buildBrief(input)
  assert.equal(brief.reason, null)
  assert.equal(typeof brief.text, 'string')
  assert.ok(brief.text.length <= 1200, `expected <= 1200 chars, got ${brief.text.length}`)
  assert.ok(brief.usedRefs.length > 0 && brief.usedRefs.length < manyEvidence.length)
  for (const id of brief.usedRefs) {
    const ev = manyEvidence.find(item => item.id === id)
    assert.ok(brief.text.includes(`[${ev.source}]`), `rendered brief must include source for ${id}`)
  }
})

test('EF09C: renders at most one unresolved check and skips resolved checks', () => {
  const basePending = validInput().pending[0]
  const input = validInput({
    pending: [
      {...basePending, id: 'p0', resolved: true, text: 'Already resolved check'},
      {...basePending, id: 'p1', text: 'First unresolved check'},
      {...basePending, id: 'p2', text: 'Second unresolved check'}
    ]
  })
  const brief = buildBrief(input)
  assert.equal(brief.reason, null)
  const pendingMatches = brief.text.match(/^Pending:/gm) ?? []
  assert.equal(pendingMatches.length, 1)
  assert.doesNotMatch(brief.text, /Already resolved check/)
  assert.match(brief.text, /First unresolved check/)
  assert.doesNotMatch(brief.text, /Second unresolved check/)
  assert.match(brief.text, /\[src\/export\.test\.mjs\]/)
})

test('EF09C: deduplicates identical facts and excludes superseded constraints', () => {
  const baseC = validInput().constraints[0]
  const baseEv = validInput().evidence[0]
  const input = validInput({
    constraints: [
      {...baseC, id: 'c0', text: 'Legacy non-UTC schema'},
      {...baseC, id: 'c1', supersedes: 'c0', text: 'Keep export schema unchanged; timestamps remain UTC.'},
      {...baseC, id: 'c1-dup', text: '  Keep export schema unchanged;   timestamps remain UTC. '}
    ],
    evidence: [
      {...baseEv, id: 'ev1', factKey: 'k1', summary: 'Export boundary check passed at r1'},
      {...baseEv, id: 'ev1-dup', factKey: 'k1', summary: 'Export boundary check passed at r1'}
    ]
  })
  const brief = buildBrief(input)
  assert.equal(brief.reason, null)
  assert.doesNotMatch(brief.text, /Legacy non-UTC schema/)
  assert.equal((brief.text.match(/Keep export schema unchanged/g) ?? []).length, 1)
  assert.equal((brief.text.match(/Export boundary check passed at r1/g) ?? []).length, 1)
  assert.deepEqual(brief.usedRefs, ['ev1'])
})

test('EF09C: prioritizes contradictions and rechecks over current history and never splits source from fact', () => {
  const baseEv = validInput().evidence[0]
  const input = validInput({
    budget: 230,
    constraints: [],
    pending: [],
    evidence: [
      {...baseEv, id: 'ev-cur', source: 'src/history.mjs', factKey: 'hist', result: 'pass', summary: 'Historical check passed long ago at r1'},
      {...baseEv, id: 'ev-stale', source: 'src/stale.mjs', factKey: 'stale', dirty: true, result: 'pass', summary: 'Stale check needs recheck'},
      {...baseEv, id: 'ev-c1', source: 'src/conflict.mjs', factKey: 'utc', result: 'pass', summary: 'UTC pass'},
      {...baseEv, id: 'ev-c2', source: 'src/conflict.mjs', factKey: 'utc', result: 'fail', summary: 'UTC fail'}
    ]
  })
  const brief = buildBrief(input)
  assert.equal(brief.reason, null)
  assert.ok(brief.text.length <= 230)
  assert.match(brief.text, /UTC pass \[src\/conflict\.mjs\]/)
  assert.match(brief.text, /UTC fail \[src\/conflict\.mjs\]/)
  assert.doesNotMatch(brief.text, /Historical check passed long ago/)
  for (const line of brief.text.split('\n').slice(1)) {
    assert.match(line, /\[[^\]]+\]$/, `line must end with intact [source]: ${line}`)
  }
})

test('EF09C: bypasses on mandatory overflow or invalid budget and is deterministic', () => {
  const bigConstraint = {
    ...validInput().constraints[0],
    mandatory: true,
    text: 'M'.repeat(1250)
  }
  const overflow = buildBrief(validInput({constraints: [bigConstraint]}))
  assert.equal(overflow.text, null)
  assert.equal(overflow.reason, 'mandatory-overflow')
  assert.deepEqual(overflow.usedRefs, [])

  const tinyBudget = buildBrief(validInput({budget: 8}))
  assert.equal(tinyBudget.text, null)
  assert.equal(tinyBudget.reason, 'mandatory-overflow')
  assert.deepEqual(tinyBudget.usedRefs, [])

  const badBudget = buildBrief(validInput({budget: 0}))
  assert.equal(badBudget.text, null)
  assert.ok(typeof badBudget.reason === 'string' && badBudget.reason.length > 0)
  assert.deepEqual(badBudget.usedRefs, [])

  const a = buildBrief(validInput())
  const b = buildBrief(validInput())
  assert.deepEqual(a, b)
})
