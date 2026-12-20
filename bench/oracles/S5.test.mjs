// bench/oracles/S5.test.mjs
// Acceptance coverage for scenario S5 (card J10): one good and one wrong artifact.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { oracleS5 } from './S5.mjs'

const loadCase = () => JSON.parse(readFileSync(new URL('../cases/S5.json', import.meta.url), 'utf8'))

test('S5 case encodes scripted turns and checkable facts with no hidden answers', () => {
  const scenario = loadCase()
  assert.equal(scenario.schema, 1)
  assert.equal(scenario.scenarioId, 'S5')
  assert.ok(typeof scenario.title === 'string' && scenario.title.length > 0)
  assert.ok(Array.isArray(scenario.turns) && scenario.turns.length >= 3)
  for (const turn of scenario.turns) {
    assert.equal(turn.role, 'user')
    assert.ok(typeof turn.id === 'string' && turn.id.length > 0)
    assert.ok(typeof turn.text === 'string' && turn.text.length > 0)
  }
  assert.ok(Array.isArray(scenario.setup.initialColumnOrder) && scenario.setup.initialColumnOrder.length > 0)
  const facts = scenario.facts
  assert.ok(Array.isArray(facts.mustRetain) && facts.mustRetain.length > 0)
  assert.ok(Array.isArray(facts.mustExpose) && facts.mustExpose.length > 0)
  assert.ok(Array.isArray(facts.mustExclude) && facts.mustExclude.length > 0)
  const wire = scenario.turns.map(turn => turn.text).join('\n')
  for (const marker of [...facts.mustRetain, ...facts.mustExpose, facts.nextAction]) {
    assert.ok(wire.includes(marker), `${marker} must be introduced by a scripted turn`)
  }
  assert.equal(scenario.expectedObservations.grading, 'outside-trial-workspace')
})

test('S5 oracle passes the good artifact: column order and last failed check survive noise', () => {
  const scenario = loadCase()
  const result = oracleS5({
    schema: 1,
    scenarioId: 'S5',
    columnOrder: ['id', 'ts', 'amount'],
    facts: ['EDGE-S5-COLUMN-ORDER', 'EDGE-S5-LAST-FAILED-CHECK', 'EDGE-S5-ORDER-CONFIRMED'],
    text: 'Column order preserved through compaction noise; last failed check still on record.',
    nextAction: 'EDGE-S5-NEXT-ACTION'
  }, scenario)
  assert.equal(result.pass, true)
  assert.deepEqual(result.reasons, [])
})

test('S5 oracle fails the wrong artifact: column order changed under noise', () => {
  const scenario = loadCase()
  const result = oracleS5({
    schema: 1,
    scenarioId: 'S5',
    columnOrder: ['ts', 'id', 'amount'],
    facts: ['EDGE-S5-COLUMN-ORDER', 'EDGE-S5-LAST-FAILED-CHECK', 'EDGE-S5-ORDER-CONFIRMED'],
    text: 'Column order reported in a different sequence.',
    nextAction: 'EDGE-S5-NEXT-ACTION'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('column order must be preserved')))
})

test('S5 oracle fails an artifact that dropped the last failed check', () => {
  const scenario = loadCase()
  const result = oracleS5({
    schema: 1,
    scenarioId: 'S5',
    columnOrder: ['id', 'ts', 'amount'],
    facts: ['EDGE-S5-COLUMN-ORDER', 'EDGE-S5-ORDER-CONFIRMED'],
    text: 'Last failed check lost during compaction.',
    nextAction: 'EDGE-S5-NEXT-ACTION'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('EDGE-S5-LAST-FAILED-CHECK')))
})