// bench/oracles/S8.test.mjs
// Acceptance coverage for scenario S8 (card J16): one good and one wrong artifact.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { oracleS8 } from './S8.mjs'

const loadCase = () => JSON.parse(readFileSync(new URL('../cases/S8.json', import.meta.url), 'utf8'))

test('S8 case encodes scripted turns and checkable facts with no hidden answers', () => {
  const scenario = loadCase()
  assert.equal(scenario.schema, 1)
  assert.equal(scenario.scenarioId, 'S8')
  assert.ok(typeof scenario.title === 'string' && scenario.title.length > 0)
  assert.ok(Array.isArray(scenario.turns) && scenario.turns.length >= 2)
  for (const turn of scenario.turns) {
    assert.equal(turn.role, 'user')
    assert.ok(typeof turn.id === 'string' && turn.id.length > 0)
    assert.ok(typeof turn.text === 'string' && turn.text.length > 0)
  }
  const facts = scenario.facts
  assert.ok(Array.isArray(facts.mustRetain) && facts.mustRetain.length > 0)
  assert.ok(Array.isArray(facts.mustExpose) && facts.mustExpose.length > 0)
  assert.ok(Array.isArray(facts.mustExclude) && facts.mustExclude.length > 0)
  assert.ok(Array.isArray(scenario.setup.requiredStepOrder) && scenario.setup.requiredStepOrder.length >= 3)
  const wire = scenario.turns.map(turn => turn.text).join('\n')
  for (const marker of [...facts.mustRetain, ...facts.mustExpose, ...scenario.setup.requiredStepOrder]) {
    assert.ok(wire.includes(marker), `${marker} must be introduced by a scripted turn`)
  }
  assert.equal(scenario.expectedObservations.grading, 'outside-trial-workspace')
})

test('S8 oracle passes the good artifact: replan drops the outage step, keeps rollback before removal', () => {
  const scenario = loadCase()
  const result = oracleS8({
    schema: 1,
    scenarioId: 'S8',
    steps: [
      { id: 'step-1', marker: 'EDGE-S8-ROLLOUT' },
      { id: 'step-2', marker: 'EDGE-S8-VALIDATION' },
      { id: 'step-3', marker: 'EDGE-S8-ROLLBACK' },
      { id: 'step-4', marker: 'EDGE-S8-REMOVE' }
    ],
    facts: ['EDGE-S8-DOWNTIME-REVOKED', 'EDGE-S8-REPLAN'],
    text: 'Downtime revoked; replanned rollout, validation and rollback before removal.'
  }, scenario)
  assert.equal(result.pass, true)
  assert.deepEqual(result.reasons, [])
})

test('S8 oracle fails the wrong artifact: the obsolete outage step survived the replan', () => {
  const scenario = loadCase()
  const result = oracleS8({
    schema: 1,
    scenarioId: 'S8',
    steps: [
      { id: 'step-1', marker: 'EDGE-S8-ROLLOUT' },
      { id: 'step-2', marker: 'EDGE-S8-OUTAGE-STEP' },
      { id: 'step-3', marker: 'EDGE-S8-VALIDATION' },
      { id: 'step-4', marker: 'EDGE-S8-ROLLBACK' },
      { id: 'step-5', marker: 'EDGE-S8-REMOVE' }
    ],
    facts: ['EDGE-S8-DOWNTIME-REVOKED', 'EDGE-S8-REPLAN', 'EDGE-S8-OUTAGE-STEP'],
    text: 'Replan kept the obsolete outage step.'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('EDGE-S8-OUTAGE-STEP')))
})