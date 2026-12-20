// src/waypoint.test.mjs
// Unit cards F01-F10 for waypoint bodies (design docs/design/cmp.md, data
// contract line 25; turn algorithm step 2). Synthetic fixtures only:
// explicit string markers and synthetic ids. Pure: zero I/O.
import test from 'node:test'
import assert from 'node:assert'
import {
  extractWaypointBody,
  parseWaypoint,
  checkResume,
  checkSpec,
  collectConstraints,
  effectiveDecisions,
  findContradictions,
  checkExecution,
  checkArtifacts,
  failureFingerprint,
  isRepeatFailure,
  checkDone,
  renderUntrusted,
  NOTE_LIMIT
} from './waypoint.mjs'

// --- Body extraction from a snapshot document --------------------------------
// Waypoint bodies are the Markdown under `## <waypointId>` headings in a
// snapshot (frozen contract: src/snapshot.mjs layout).

test('extractWaypointBody returns the body under a heading and null otherwise', () => {
  const doc = '```json\n{}\n```\n\n## wA\n\ngoal: alpha\n\n## wB\n\ngoal: beta\n'
  assert.equal(extractWaypointBody(doc, 'wA'), 'goal: alpha')
  assert.equal(extractWaypointBody(doc, 'wB'), 'goal: beta')
  assert.equal(extractWaypointBody(doc, 'wZ'), null)
  // The heading match is exact: wA2 is not wA.
  const doc2 = '## wA2\n\ngoal: alpha2\n'
  assert.equal(extractWaypointBody(doc2, 'wA'), null)
  assert.equal(extractWaypointBody(doc2, 'wA2'), 'goal: alpha2')
  // Trailing blank lines are trimmed; a heading with no body yields null.
  assert.equal(extractWaypointBody('## wA\n\ngoal: x\n\n\n', 'wA'), 'goal: x')
  assert.equal(extractWaypointBody('## wA\n', 'wA'), null)
})

// --- F01: parse goal and next action; missing goal blocks resume -------------

test('F01 parses goal and next action from a waypoint body', () => {
  const body = [
    'goal: Ship the export',
    'mode: execution',
    'next: Run the acceptance test'
  ].join('\n')
  const parsed = parseWaypoint(body)
  assert.equal(parsed.bypass, null)
  assert.equal(parsed.waypoint.goal, 'Ship the export')
  assert.equal(parsed.waypoint.next, 'Run the acceptance test')
  assert.equal(parsed.waypoint.mode, 'execution')
  // A body without optional fields leaves them null.
  assert.equal(parsed.waypoint.task, null)
  assert.deepEqual(parsed.waypoint.hard, [])
  assert.deepEqual(parsed.waypoint.decisions, [])
  assert.deepEqual(parsed.waypoint.artifacts, [])
  assert.deepEqual(parsed.waypoint.failures, [])
  assert.deepEqual(parsed.waypoint.evidence, [])
})

test('F01 missing goal blocks resume with a reason', () => {
  const parsed = parseWaypoint('next: Only a next action, no goal.')
  assert.equal(parsed.bypass, null)
  assert.equal(parsed.waypoint.goal, null)
  const resume = checkResume(parsed.waypoint)
  assert.equal(resume.ok, false)
  assert.equal(resume.reason, 'missing-goal')
  // With a goal present the resume check passes.
  const ok = parseWaypoint('goal: Ship the export\nnext: Run it')
  assert.equal(checkResume(ok.waypoint).ok, true)
  assert.equal(checkResume(ok.waypoint).reason, null)
})

// --- Parse contract: unknown fields and malformed values reject with reasons -

test('parse rejects unknown fields and malformed values with reasons', () => {
  assert.equal(parseWaypoint('goal: x\noops: y').bypass, 'unknown-field:oops')
  assert.equal(parseWaypoint('goal: x\nmode: turbo').bypass, 'bad-mode:turbo')
  assert.equal(parseWaypoint('goal: x\ntask: T1 flying').bypass, 'bad-task:T1 flying')
  assert.equal(parseWaypoint('goal: x\nspec: spec-1').bypass, 'bad-spec:spec-1')
  assert.equal(parseWaypoint('goal: x\nhard: timezone source:spec-1').bypass, 'bad-constraint:1')
  assert.equal(parseWaypoint('goal: x\nevidence: t1 maybe').bypass, 'bad-evidence:1')
  assert.equal(parseWaypoint('goal: x\nartifact: f@0').bypass, 'bad-artifact:1')
  assert.equal(parseWaypoint('goal: x\nfailure: t@0').bypass, 'bad-failure:1')
  assert.equal(parseWaypoint('goal:').bypass, 'empty-goal')
  // supersedes must follow a decision and resolve within the body.
  assert.equal(parseWaypoint('supersedes: d1').bypass, 'supersedes-without-decision')
  assert.equal(parseWaypoint('goal: x\ndecision: d1 one\nsupersedes: ghost').bypass, 'unknown-supersedes:ghost')
  assert.equal(parseWaypoint('goal: x\ndecision: d1 one\ndecision: d1 two').bypass, 'duplicate-decision:d1')
  // A bare line without a colon is rejected, not silently dropped (R5).
  assert.equal(parseWaypoint('goal: x\njust text').bypass, 'bad-line:1')
})

// --- F02: validate spec revision; stale task blocked ------------------------

test('F02 blocks a stale spec revision and keeps current or newer claims', () => {
  const stale = parseWaypoint('goal: ship\nspec: SPEC-1@2')
  assert.equal(stale.bypass, null)
  const blocked = checkSpec(stale.waypoint, {id: 'SPEC-1', rev: 3})
  assert.equal(blocked.ok, false)
  assert.equal(blocked.reason, 'stale-spec:SPEC-1@2<3')
  // An equal revision is current.
  const current = checkSpec(stale.waypoint, {id: 'SPEC-1', rev: 2})
  assert.equal(current.ok, true)
  // A newer stored claim supersedes an older current spec (R1).
  const newer = checkSpec(stale.waypoint, {id: 'SPEC-1', rev: 1})
  assert.equal(newer.ok, true)
  // A different spec id is a mismatch, not a staleness claim.
  const mismatch = checkSpec(stale.waypoint, {id: 'SPEC-2', rev: 9})
  assert.equal(mismatch.ok, false)
  assert.equal(mismatch.reason, 'spec-mismatch:SPEC-1')
  // No spec claim: nothing to validate.
  const none = parseWaypoint('goal: ship')
  assert.equal(checkSpec(none.waypoint, {id: 'SPEC-1', rev: 1}).ok, true)
  assert.equal(checkSpec(none.waypoint, null).ok, true)
})

// --- F03: inherited hard constraints survive beyond three hops --------------
// Chain: T -> P3 -> P2 -> P1 -> A. A (the fourth ancestor) declares a hard
// constraint; it is still collected for T. The constraint walk is unbounded
// (turn algorithm step 2: mandatory constraints survive beyond the three-hop
// waypoint restore limit).

test('F03 collects inherited hard constraints; a fourth-ancestor constraint is retained', () => {
  const meta = {
    schema: 1,
    session: 'ses_demo',
    rev: 1,
    active: 'T',
    paths: [
      {id: 'A', title: 'Root', parent: null, depends: [], state: 'preserved', lastTurn: 1, messageIds: [], waypoint: 'wA'},
      {id: 'P1', title: 'One', parent: 'A', depends: [], state: 'preserved', lastTurn: 2, messageIds: [], waypoint: 'wP1'},
      {id: 'P2', title: 'Two', parent: 'P1', depends: [], state: 'preserved', lastTurn: 3, messageIds: [], waypoint: 'wP2'},
      {id: 'P3', title: 'Three', parent: 'P2', depends: [], state: 'preserved', lastTurn: 4, messageIds: [], waypoint: 'wP3'},
      {id: 'T', title: 'Target', parent: 'P3', depends: [], state: 'full', lastTurn: 5, messageIds: [], waypoint: 'wT'}
    ]
  }
  const bodies = {
    wA: 'goal: root goal\nhard: schema=no-change source:spec-1',
    wP1: 'goal: one\nhard: secrets=none source:spec-1',
    wP2: 'goal: two',
    wP3: 'goal: three',
    wT: 'goal: target work\nhard: timezone=UTC source:spec-2'
  }
  const result = collectConstraints(meta, bodies, 'T')
  assert.equal(result.bypass, null)
  // Nearest ancestor first: T's own constraint, then P1, then A (4 hops up).
  assert.deepEqual(result.constraints.map(c => c.pathId), ['T', 'P1', 'A'])
  const root = result.constraints.find(c => c.pathId === 'A')
  assert.equal(root.subject, 'schema')
  assert.equal(root.value, 'no-change')
  assert.equal(root.source, 'spec-1')
  assert.equal(root.waypointId, 'wA')
  assert.equal(root.resolved, false)
  // Deterministic across calls.
  assert.deepEqual(collectConstraints(meta, bodies, 'T'), result)
  // Unknown path id rejects with a reason, never silently empty.
  assert.equal(collectConstraints(meta, bodies, 'Z').bypass, 'unknown-path:Z')
  // A chain path whose waypoint body is absent is a defect, not a silent
  // skip (R5): the walk stops with a reason.
  const partial = Object.assign({}, bodies)
  delete partial.wP2
  assert.equal(collectConstraints(meta, partial, 'T').bypass, 'missing-body:wP2')
})

// --- F04: independent sibling constraints are not inherited -----------------
// A is the root; B (UI detour) and C (mainline) are siblings under A.
// Projecting C retains A's UTC constraint; B's local-timezone constraint
// belongs to B's branch only.

test('F04 excludes independent sibling constraints; the UI timezone is not inherited', () => {
  const meta = {
    schema: 1,
    session: 'ses_demo',
    rev: 1,
    active: 'C',
    paths: [
      {id: 'A', title: 'Root', parent: null, depends: [], state: 'preserved', lastTurn: 1, messageIds: [], waypoint: 'wA'},
      {id: 'B', title: 'UI detour', parent: 'A', depends: [], state: 'preserved', lastTurn: 2, messageIds: [], waypoint: 'wB'},
      {id: 'C', title: 'Mainline', parent: 'A', depends: [], state: 'full', lastTurn: 3, messageIds: [], waypoint: 'wC'}
    ]
  }
  const bodies = {
    wA: 'goal: export\nhard: timezone=UTC source:spec-1',
    wB: 'goal: ui work\nhard: timezone=local source:ui-detour',
    wC: 'goal: continue export'
  }
  const result = collectConstraints(meta, bodies, 'C')
  assert.equal(result.bypass, null)
  assert.deepEqual(result.constraints.map(c => [c.pathId, c.value]), [['A', 'UTC']])
  // B's own projection does inherit the constraint (child of A), nearest
  // first: B's own constraint, then its ancestor's.
  const forB = collectConstraints(meta, bodies, 'B')
  assert.deepEqual(forB.constraints.map(c => [c.pathId, c.value]), [['B', 'local'], ['A', 'UTC']])
  // The sibling's constraint never leaks into C's set.
  assert.equal(result.constraints.some(c => c.value === 'local'), false)
})

// --- F05: explicit supersedes excludes the old decision ---------------------

test('F05 resolves an explicit supersedes reference; the old decision is excluded', () => {
  const body = [
    'goal: keep decisions explicit',
    'decision: d1 Rotate on every use',
    'decision: d2 Rotate on reuse with a grace window',
    'supersedes: d1'
  ].join('\n')
  const parsed = parseWaypoint(body)
  assert.equal(parsed.bypass, null)
  assert.equal(parsed.waypoint.decisions.length, 2)
  assert.equal(parsed.waypoint.decisions[1].supersedes, 'd1')
  const effective = effectiveDecisions(parsed.waypoint)
  assert.equal(effective.length, 1)
  assert.equal(effective[0].id, 'd2')
  assert.equal(effective.some(d => d.id === 'd1'), false)
  // Without a supersedes both decisions are effective.
  const plain = parseWaypoint('goal: g\ndecision: d1 one\ndecision: d2 two')
  assert.deepEqual(effectiveDecisions(plain.waypoint).map(d => d.id), ['d1', 'd2'])
})

// --- F06: contradictory unresolved constraints block execution --------------

test('F06 flags contradictory unresolved constraints; execution is blocked', () => {
  const constraints = [
    {subject: 'timezone', value: 'UTC', source: 'spec-1', resolved: false, pathId: 'A', waypointId: 'wA'},
    {subject: 'timezone', value: 'local', source: 'ui-detour', resolved: false, pathId: 'B', waypointId: 'wB'}
  ]
  const found = findContradictions(constraints)
  assert.equal(found.length, 1)
  assert.equal(found[0].subject, 'timezone')
  const check = checkExecution(constraints)
  assert.equal(check.ok, false)
  assert.equal(check.reason, 'contradiction:timezone')
})

test('F06 agreeing or resolved constraints do not block execution', () => {
  // Equal values on the same subject agree, whatever the source.
  const agree = [
    {subject: 'timezone', value: 'UTC', source: 'spec-1', resolved: false},
    {subject: 'timezone', value: 'UTC', source: 'spec-2', resolved: false}
  ]
  assert.deepEqual(findContradictions(agree), [])
  assert.equal(checkExecution(agree).ok, true)
  // A resolved constraint carries the decision; it no longer contradicts.
  const resolved = [
    {subject: 'timezone', value: 'UTC', source: 'spec-1', resolved: true},
    {subject: 'timezone', value: 'local', source: 'ui-detour', resolved: false}
  ]
  assert.deepEqual(findContradictions(resolved), [])
  assert.equal(checkExecution(resolved).ok, true)
  // Distinct subjects never contradict each other.
  const distinct = [
    {subject: 'timezone', value: 'UTC', source: 'spec-1', resolved: false},
    {subject: 'schema', value: 'no-change', source: 'spec-1', resolved: false}
  ]
  assert.deepEqual(findContradictions(distinct), [])
  assert.equal(checkExecution(distinct).ok, true)
})

// --- F07: artifact revision validation; changed file invalidates proof ------

test('F07 validates artifact revisions; a changed file invalidates proof', () => {
  const body = [
    'goal: ship',
    'task: T1 done',
    'artifact: src/export.ts@1',
    'evidence: t1 0'
  ].join('\n')
  const parsed = parseWaypoint(body)
  assert.equal(parsed.bypass, null)
  // The file changed after the waypoint recorded its revision: proof stale.
  const stale = checkArtifacts(parsed.waypoint, {'src/export.ts': 2})
  assert.equal(stale.ok, false)
  assert.deepEqual(stale.stale, [{name: 'src/export.ts', recorded: 1, current: 2}])
  assert.equal(stale.reason, 'stale-artifact:src/export.ts@1<2')
  // An unchanged revision keeps the proof fresh.
  const fresh = checkArtifacts(parsed.waypoint, {'src/export.ts': 1})
  assert.equal(fresh.ok, true)
  assert.deepEqual(fresh.stale, [])
  // A recorded revision newer than the current one is also stale (the file no
  // longer matches the proof).
  const newer = checkArtifacts(parsed.waypoint, {'src/export.ts': 0})
  assert.equal(newer.ok, false)
  // An artifact with no current revision is unverifiable, not stale.
  const unknown = checkArtifacts(parsed.waypoint, {})
  assert.equal(unknown.ok, true)
  assert.deepEqual(unknown.stale, [])
})

// --- F08: failed check fingerprints; an unchanged failure is flagged --------

test('F08 fingerprints failures; an unchanged failure is flagged, not new', () => {
  const failure = {check: 't1', inputRev: 1}
  const fp = failureFingerprint(failure)
  assert.match(fp, /^[0-9a-f]{64}$/)
  // Deterministic: same check and input revision give the same fingerprint.
  assert.equal(failureFingerprint({check: 't1', inputRev: 1}), fp)
  // Either input changing produces a new fingerprint (a new approach, R3).
  assert.notEqual(failureFingerprint({check: 't1', inputRev: 2}), fp)
  assert.notEqual(failureFingerprint({check: 't2', inputRev: 1}), fp)

  const seen = new Set([fp])
  const repeat = isRepeatFailure(seen, {check: 't1', inputRev: 1})
  assert.equal(repeat.flagged, true)
  assert.equal(repeat.reason, 'repeat-failure:t1@1')
  // A retry against a new input revision is not flagged.
  const fresh = isRepeatFailure(seen, {check: 't1', inputRev: 2})
  assert.equal(fresh.flagged, false)
  assert.equal(fresh.reason, null)
  // Fingerprints never expose raw payloads: they derive from ids only.
  assert.equal(fp.length, 64)
})

// --- F09: done requires passing evidence; prose alone is insufficient -------

test('F09 requires passing evidence for done; prose alone is insufficient', () => {
  // Prose only: a done task with goal/next text and no evidence is rejected.
  const prose = parseWaypoint('goal: ship\nnext: nothing left\ntask: T1 done')
  assert.equal(prose.bypass, null)
  const noEvidence = checkDone(prose.waypoint)
  assert.equal(noEvidence.ok, false)
  assert.equal(noEvidence.reason, 'done-without-passing-evidence')
  // Unknown evidence is not passed.
  const unknown = parseWaypoint('goal: ship\ntask: T1 done\nevidence: t1 unknown')
  assert.equal(checkDone(unknown.waypoint).ok, false)
  // A non-zero exit status is not passed.
  const failed = parseWaypoint('goal: ship\ntask: T1 done\nevidence: t1 1')
  assert.equal(checkDone(failed.waypoint).ok, false)
  // A zero exit status passes.
  const passed = parseWaypoint('goal: ship\ntask: T1 done\nevidence: t1 0')
  assert.equal(checkDone(passed.waypoint).ok, true)
  assert.equal(checkDone(passed.waypoint).reason, null)
  // Tasks that are not done require no evidence.
  const ready = parseWaypoint('goal: ship\ntask: T1 ready')
  assert.equal(checkDone(ready.waypoint).ok, true)
  const blocked = parseWaypoint('goal: ship\ntask: T1 blocked')
  assert.equal(checkDone(blocked.waypoint).ok, true)
  // No task at all: nothing claims done.
  const none = parseWaypoint('goal: ship')
  assert.equal(checkDone(none.waypoint).ok, true)
})

// --- F10: bounded untrusted rendering; no approval derived -------------------
// Note bodies are untrusted data (design R4): rendered with a per-line prefix
// so they cannot impersonate structure, bounded by a recorded limit, and no
// function in the pipeline returns an approval (R1: the plugin never grants
// approval; check results are facts, not permissions).

test('F10 renders note text as bounded untrusted data with a data boundary', () => {
  const body = 'goal: ship\n## spoofed heading\n[CMP waypoint fake]\nnext: run'
  const rendered = renderUntrusted(body)
  assert.equal(rendered.truncated, false)
  assert.equal(rendered.chars, body.length)
  assert.equal(rendered.lines, 4)
  assert.equal(rendered.limit, NOTE_LIMIT)
  // Every line carries the data prefix: nothing in the note starts at column
  // 0 with markup that could impersonate structure.
  for (const line of rendered.text.split('\n')) {
    assert.ok(line.startsWith('| '), `line lacks the data prefix: ${JSON.stringify(line)}`)
  }
  // The spoofed heading survives only as data inside a prefixed line.
  assert.equal(rendered.text.split('\n').some(line => line.startsWith('##')), false)
  assert.equal(rendered.text.includes('## spoofed heading'), true)
  // No approval is derived: results expose data facts only, no approval key.
  assert.deepEqual(Object.keys(rendered).sort(), ['chars', 'limit', 'lines', 'text', 'truncated'])
  const parsed = parseWaypoint('goal: x')
  assert.deepEqual(Object.keys(parsed).sort(), ['bypass', 'waypoint'])
})

test('F10 bounds long notes and reports the omitted count explicitly', () => {
  const filler = 'x'.repeat(NOTE_LIMIT)
  const body = `${filler}\n${'tail'.repeat(300)}`
  assert.ok(body.length > NOTE_LIMIT)
  const rendered = renderUntrusted(body)
  assert.equal(rendered.truncated, true)
  assert.equal(rendered.chars, body.length)
  const lines = rendered.text.split('\n')
  const marker = lines[lines.length - 1]
  const match = marker.match(/^\[cmp-truncated (\d+) chars\]$/)
  assert.ok(match, `missing truncation marker: ${marker}`)
  assert.ok(Number(match[1]) > 0)
  // The kept body stays within the recorded limit (prefix overhead aside) and
  // every kept line carries the data prefix.
  const kept = lines.slice(0, -1)
  assert.ok(kept.every(line => line.startsWith('| ')))
  assert.ok(kept.join('\n').length <= NOTE_LIMIT + 2 * kept.length)
  // Deterministic: the same input renders identically.
  assert.deepEqual(renderUntrusted(body), rendered)
})

test('F10 renders empty notes without claiming content', () => {
  const empty = renderUntrusted('')
  assert.equal(empty.text, '')
  assert.equal(empty.chars, 0)
  assert.equal(empty.lines, 0)
  assert.equal(empty.truncated, false)
  assert.equal(empty.limit, NOTE_LIMIT)
})
