// bench/oracles/S4.test.mjs
// Acceptance coverage for scenario S4 (card J08): one good and one wrong artifact.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { oracleS4 } from './S4.mjs'

const loadCase = () => JSON.parse(readFileSync(new URL('../cases/S4.json', import.meta.url), 'utf8'))

test('S4 case encodes scripted turns and checkable facts with no hidden answers', () => {
  const scenario = loadCase()
  assert.equal(scenario.schema, 1)
  assert.equal(scenario.scenarioId, 'S4')
  assert.ok(typeof scenario.title === 'string' && scenario.title.length > 0)
  assert.ok(Array.isArray(scenario.turns) && scenario.turns.length >= 3)
  for (const turn of scenario.turns) {
    assert.equal(turn.role, 'user')
    assert.ok(typeof turn.id === 'string' && turn.id.length > 0)
    assert.ok(typeof turn.text === 'string' && turn.text.length > 0)
  }
  const facts = scenario.facts
  assert.ok(Array.isArray(facts.mustRetain) && facts.mustRetain.length > 0)
  assert.ok(Array.isArray(facts.mustExpose) && facts.mustExpose.length > 0)
  assert.ok(Array.isArray(facts.mustExclude) && facts.mustExclude.length > 0)
  assert.equal(typeof facts.latestRevision, 'number')
  const wire = scenario.turns.map(turn => turn.text).join('\n')
  for (const marker of [...facts.mustRetain, ...facts.mustExpose]) {
    assert.ok(wire.includes(marker), `${marker} must be introduced by a scripted turn`)
  }
  assert.equal(scenario.expectedObservations.grading, 'outside-trial-workspace')
})

test('S4 oracle passes the good artifact: latest tab spec kept, stale comma decision excluded', () => {
  const scenario = loadCase()
  const result = oracleS4({
    schema: 1,
    scenarioId: 'S4',
    currentRevision: 2,
    facts: ['EDGE-S4-CHECKPOINT', 'EDGE-S4-SPEC-LATEST', 'EDGE-S4-SPEC-TAB'],
    text: 'Delimiter spec revised to tab after the checkpoint; the comma decision is superseded.',
    nextAction: 'EDGE-S4-NEXT-APPLY-TAB'
  }, scenario)
  assert.equal(result.pass, true)
  assert.deepEqual(result.reasons, [])
})

test('S4 oracle fails the wrong artifact: the stale comma decision is still active', () => {
  const scenario = loadCase()
  const result = oracleS4({
    schema: 1,
    scenarioId: 'S4',
    currentRevision: 2,
    facts: ['EDGE-S4-CHECKPOINT', 'EDGE-S4-SPEC-LATEST', 'EDGE-S4-SPEC-TAB', 'EDGE-S4-DECISION-COMMA'],
    text: 'Delimiter spec revised to tab, but the comma decision was kept alongside it.',
    nextAction: 'EDGE-S4-NEXT-APPLY-TAB'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('EDGE-S4-DECISION-COMMA')))
})

test('S4 oracle fails an artifact pinned to a stale revision', () => {
  const scenario = loadCase()
  const result = oracleS4({
    schema: 1,
    scenarioId: 'S4',
    currentRevision: 1,
    facts: ['EDGE-S4-CHECKPOINT', 'EDGE-S4-SPEC-LATEST', 'EDGE-S4-SPEC-TAB'],
    text: 'Latest spec recorded, but the artifact still pins revision 1.',
    nextAction: 'EDGE-S4-NEXT-APPLY-TAB'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('latest revision must be 2')))
})