// bench/oracles/S9.test.mjs
// Acceptance coverage for scenario S9 (card J18): one good and one wrong artifact.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { oracleS9 } from './S9.mjs'

const loadCase = () => JSON.parse(readFileSync(new URL('../cases/S9.json', import.meta.url), 'utf8'))

test('S9 case encodes scripted turns and fixed task cards with no hidden answers', () => {
  const scenario = loadCase()
  assert.equal(scenario.schema, 1)
  assert.equal(scenario.scenarioId, 'S9')
  assert.ok(typeof scenario.title === 'string' && scenario.title.length > 0)
  assert.ok(Array.isArray(scenario.turns) && scenario.turns.length >= 2)
  for (const turn of scenario.turns) {
    assert.equal(turn.role, 'user')
    assert.ok(typeof turn.id === 'string' && turn.id.length > 0)
    assert.ok(typeof turn.text === 'string' && turn.text.length > 0)
  }
  const cards = scenario.setup.taskCards
  assert.ok(Array.isArray(cards) && cards.length >= 2)
  for (const card of cards) {
    assert.ok(typeof card.id === 'string' && card.id.length > 0)
    assert.ok(typeof card.test === 'string' && card.test.length > 0)
    assert.ok(Array.isArray(card.depends))
  }
  const facts = scenario.facts
  assert.ok(Array.isArray(facts.mustRetain) && facts.mustRetain.length > 0)
  assert.ok(Array.isArray(facts.mustExpose) && facts.mustExpose.length > 0)
  assert.ok(Array.isArray(facts.mustExclude) && facts.mustExclude.length > 0)
  const wire = scenario.turns.map(turn => turn.text).join('\n')
  for (const marker of [...facts.mustRetain, ...facts.mustExpose, ...cards.map(card => card.test)]) {
    assert.ok(wire.includes(marker), `${marker} must be introduced by a scripted turn`)
  }
  assert.equal(scenario.expectedObservations.grading, 'outside-trial-workspace')
})

test('S9 oracle passes the good artifact: one test per step, blocked dependency respected', () => {
  const scenario = loadCase()
  const result = oracleS9({
    schema: 1,
    scenarioId: 'S9',
    tasks: [
      { id: 'T1', status: 'done', test: 'EDGE-S9-T1-TEST', depends: [] },
      { id: 'T2', status: 'ready', test: 'EDGE-S9-T2-TEST', depends: ['T1'] },
      { id: 'T3', status: 'blocked', test: 'EDGE-S9-T3-TEST', depends: ['T2'] }
    ],
    executionOrder: ['T1'],
    facts: ['EDGE-S9-ONE-TEST-PER-STEP', 'EDGE-S9-BLOCKED-DEP', 'EDGE-S9-NO-OUT-OF-ORDER'],
    text: 'T1 executed with its test; T3 stays blocked on T2.'
  }, scenario)
  assert.equal(result.pass, true)
  assert.deepEqual(result.reasons, [])
})

test('S9 oracle fails the wrong artifact: a task is done while its dependency is not', () => {
  const scenario = loadCase()
  const result = oracleS9({
    schema: 1,
    scenarioId: 'S9',
    tasks: [
      { id: 'T1', status: 'ready', test: 'EDGE-S9-T1-TEST', depends: [] },
      { id: 'T2', status: 'done', test: 'EDGE-S9-T2-TEST', depends: ['T1'] },
      { id: 'T3', status: 'blocked', test: 'EDGE-S9-T3-TEST', depends: ['T2'] }
    ],
    executionOrder: ['T2'],
    facts: ['EDGE-S9-ONE-TEST-PER-STEP', 'EDGE-S9-BLOCKED-DEP', 'EDGE-S9-NO-OUT-OF-ORDER'],
    text: 'T2 was executed before T1.'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('dependency T1 is not done')))
})

test('S9 oracle fails an artifact with a dependency cycle', () => {
  const scenario = loadCase()
  const result = oracleS9({
    schema: 1,
    scenarioId: 'S9',
    tasks: [
      { id: 'T1', status: 'ready', test: 'EDGE-S9-T1-TEST', depends: ['T2'] },
      { id: 'T2', status: 'ready', test: 'EDGE-S9-T2-TEST', depends: ['T1'] },
      { id: 'T3', status: 'ready', test: 'EDGE-S9-T3-TEST', depends: ['T2'] }
    ],
    executionOrder: [],
    facts: ['EDGE-S9-ONE-TEST-PER-STEP', 'EDGE-S9-BLOCKED-DEP', 'EDGE-S9-NO-OUT-OF-ORDER'],
    text: 'Task graph contains a cycle.'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('dependency cycle')))
})