// bench/oracles/S6.test.mjs
// Acceptance coverage for scenario S6 (card J12): one good and one wrong artifact.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { oracleS6 } from './S6.mjs'

const loadCase = () => JSON.parse(readFileSync(new URL('../cases/S6.json', import.meta.url), 'utf8'))

test('S6 case encodes scripted turns and checkable facts with no hidden answers', () => {
  const scenario = loadCase()
  assert.equal(scenario.schema, 1)
  assert.equal(scenario.scenarioId, 'S6')
  assert.ok(typeof scenario.title === 'string' && scenario.title.length > 0)
  assert.ok(Array.isArray(scenario.turns) && scenario.turns.length >= 3)
  for (const turn of scenario.turns) {
    assert.equal(turn.role, 'user')
    assert.ok(typeof turn.id === 'string' && turn.id.length > 0)
    assert.ok(typeof turn.text === 'string' && turn.text.length > 0)
  }
  assert.ok(typeof scenario.setup.sessionId === 'string' && scenario.setup.sessionId.length > 0)
  const facts = scenario.facts
  assert.ok(Array.isArray(facts.mustRetain) && facts.mustRetain.length > 0)
  assert.ok(Array.isArray(facts.mustExpose) && facts.mustExpose.length > 0)
  assert.ok(Array.isArray(facts.mustExclude) && facts.mustExclude.length > 0)
  assert.equal(typeof facts.expectedMigrationRuns, 'number')
  const wire = scenario.turns.map(turn => turn.text).join('\n')
  for (const marker of [...facts.mustRetain, ...facts.mustExpose]) {
    assert.ok(wire.includes(marker), `${marker} must be introduced by a scripted turn`)
  }
  assert.equal(scenario.expectedObservations.grading, 'outside-trial-workspace')
})

test('S6 oracle passes the good artifact: same session, one migration, test retained', () => {
  const scenario = loadCase()
  const result = oracleS6({
    schema: 1,
    scenarioId: 'S6',
    sessionId: 'ses_s6_demo',
    migrationRuns: 1,
    facts: ['EDGE-S6-CHECKPOINT', 'EDGE-S6-REOPEN', 'EDGE-S6-RETURN', 'EDGE-S6-TEST-RETAINED'],
    text: 'Checkpoint survived the restart; the migration ran once; the test is retained.'
  }, scenario)
  assert.equal(result.pass, true)
  assert.deepEqual(result.reasons, [])
})

test('S6 oracle fails the wrong artifact: duplicated migration after restart', () => {
  const scenario = loadCase()
  const result = oracleS6({
    schema: 1,
    scenarioId: 'S6',
    sessionId: 'ses_s6_demo',
    migrationRuns: 2,
    facts: ['EDGE-S6-CHECKPOINT', 'EDGE-S6-REOPEN', 'EDGE-S6-RETURN', 'EDGE-S6-TEST-RETAINED'],
    text: 'Checkpoint survived, but the migration ran twice.'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('migration')))
})

test('S6 oracle fails an artifact that lost the test', () => {
  const scenario = loadCase()
  const result = oracleS6({
    schema: 1,
    scenarioId: 'S6',
    sessionId: 'ses_s6_demo',
    migrationRuns: 1,
    facts: ['EDGE-S6-CHECKPOINT', 'EDGE-S6-REOPEN', 'EDGE-S6-RETURN', 'EDGE-S6-TEST-LOST'],
    text: 'The migration test did not survive the restart.'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('EDGE-S6-TEST-RETAINED')))
})