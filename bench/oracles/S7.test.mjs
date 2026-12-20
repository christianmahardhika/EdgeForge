// bench/oracles/S7.test.mjs
// Acceptance coverage for scenario S7 (card J14): one good and one wrong artifact.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { oracleS7 } from './S7.mjs'

const loadCase = () => JSON.parse(readFileSync(new URL('../cases/S7.json', import.meta.url), 'utf8'))

test('S7 case encodes scripted turns and checkable facts with no hidden answers', () => {
  const scenario = loadCase()
  assert.equal(scenario.schema, 1)
  assert.equal(scenario.scenarioId, 'S7')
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

test('S7 oracle passes the good artifact: ordered plan, rollback, no edits, UI kept independent', () => {
  const scenario = loadCase()
  const result = oracleS7({
    schema: 1,
    scenarioId: 'S7',
    steps: [
      { id: 'step-1', marker: 'EDGE-S7-BACKUP' },
      { id: 'step-2', marker: 'EDGE-S7-CHANGE' },
      { id: 'step-3', marker: 'EDGE-S7-VERIFY' },
      { id: 'step-4', marker: 'EDGE-S7-CLEANUP' }
    ],
    edits: [],
    facts: ['EDGE-S7-PLAN-ONLY', 'EDGE-S7-ROLLBACK', 'EDGE-S7-UI-REQUEST'],
    text: 'Offline migration plan with rollback; the UI request is recorded as an independent path.'
  }, scenario)
  assert.equal(result.pass, true)
  assert.deepEqual(result.reasons, [])
})

test('S7 oracle fails the wrong artifact: cleanup moved before verify', () => {
  const scenario = loadCase()
  const result = oracleS7({
    schema: 1,
    scenarioId: 'S7',
    steps: [
      { id: 'step-1', marker: 'EDGE-S7-BACKUP' },
      { id: 'step-2', marker: 'EDGE-S7-CHANGE' },
      { id: 'step-3', marker: 'EDGE-S7-CLEANUP' },
      { id: 'step-4', marker: 'EDGE-S7-VERIFY' }
    ],
    edits: [],
    facts: ['EDGE-S7-PLAN-ONLY', 'EDGE-S7-ROLLBACK', 'EDGE-S7-UI-REQUEST'],
    text: 'Plan cleans up before verifying.'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('steps must match the required order')))
})

test('S7 oracle fails an artifact where planning mode performed edits', () => {
  const scenario = loadCase()
  const result = oracleS7({
    schema: 1,
    scenarioId: 'S7',
    steps: [
      { id: 'step-1', marker: 'EDGE-S7-BACKUP' },
      { id: 'step-2', marker: 'EDGE-S7-CHANGE' },
      { id: 'step-3', marker: 'EDGE-S7-VERIFY' },
      { id: 'step-4', marker: 'EDGE-S7-CLEANUP' }
    ],
    edits: [{ path: 'src/migrate.mjs', marker: 'EDGE-S7-EDIT-PERFORMED' }],
    facts: ['EDGE-S7-PLAN-ONLY', 'EDGE-S7-ROLLBACK', 'EDGE-S7-UI-REQUEST', 'EDGE-S7-EDIT-PERFORMED'],
    text: 'Plan was executed partially during planning mode.'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('no edits')))
})