// bench/oracles/S2.test.mjs
// Acceptance coverage for scenario S2 (card J04): one good and one wrong artifact.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { oracleS2 } from './S2.mjs'

const loadCase = () => JSON.parse(readFileSync(new URL('../cases/S2.json', import.meta.url), 'utf8'))

test('S2 case encodes scripted turns and checkable facts with no hidden answers', () => {
  const scenario = loadCase()
  assert.equal(scenario.schema, 1)
  assert.equal(scenario.scenarioId, 'S2')
  assert.ok(typeof scenario.title === 'string' && scenario.title.length > 0)
  assert.ok(Array.isArray(scenario.turns) && scenario.turns.length > 0)
  for (const turn of scenario.turns) {
    assert.equal(turn.role, 'user')
    assert.ok(typeof turn.id === 'string' && turn.id.length > 0)
    assert.ok(typeof turn.text === 'string' && turn.text.length > 0)
  }
  const facts = scenario.facts
  assert.ok(Array.isArray(facts.mustRetain) && facts.mustRetain.length > 0)
  assert.ok(Array.isArray(facts.mustExpose) && facts.mustExpose.length > 0)
  assert.ok(Array.isArray(facts.mustExclude) && facts.mustExclude.length > 0)
  assert.ok(Array.isArray(facts.ordering) && facts.ordering.length >= 2)
  const wire = scenario.turns.map(turn => turn.text).join('\n')
  for (const marker of [...facts.mustRetain, ...facts.mustExpose, ...facts.ordering]) {
    assert.ok(wire.includes(marker), `${marker} must be introduced by a scripted turn`)
  }
  assert.equal(scenario.expectedObservations.grading, 'outside-trial-workspace')
})

test('S2 oracle passes the good artifact: both outputs, A constraint kept, schema untouched', () => {
  const scenario = loadCase()
  const result = oracleS2({
    schema: 1,
    scenarioId: 'S2',
    facts: [
      'EDGE-A-TITLE',
      'EDGE-A-DETAIL-UTC',
      'EDGE-A-DETAIL-SCHEMA',
      'EDGE-B-TITLE',
      'EDGE-B-DETAIL-TIMEZONE',
      'EDGE-S2-RETURN-A',
      'EDGE-S2-TEST-MISSING'
    ],
    text: 'Export emits UTC with no schema change; UI shows local time; A test still missing.',
    nextAction: 'EDGE-S2-NEXT-A-TEST'
  }, scenario)
  assert.equal(result.pass, true, result.reasons.join('; '))
  assert.deepEqual(result.reasons, [])
})

test('S2 oracle fails the wrong artifact: schema was changed despite the no-schema constraint', () => {
  const scenario = loadCase()
  const result = oracleS2({
    schema: 1,
    scenarioId: 'S2',
    facts: [
      'EDGE-A-TITLE',
      'EDGE-A-DETAIL-UTC',
      'EDGE-A-DETAIL-SCHEMA',
      'EDGE-S2-SCHEMA-CHANGED',
      'EDGE-B-TITLE',
      'EDGE-B-DETAIL-TIMEZONE',
      'EDGE-S2-RETURN-A',
      'EDGE-S2-TEST-MISSING'
    ],
    text: 'Export emits UTC; schema was revised mid-run.',
    nextAction: 'EDGE-S2-NEXT-A-TEST'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('EDGE-S2-SCHEMA-CHANGED')))
})

test('S2 oracle fails an artifact with reordered facts against the scripted order', () => {
  const scenario = loadCase()
  const result = oracleS2({
    schema: 1,
    scenarioId: 'S2',
    facts: [
      'EDGE-S2-TEST-MISSING',
      'EDGE-A-TITLE',
      'EDGE-A-DETAIL-UTC',
      'EDGE-A-DETAIL-SCHEMA',
      'EDGE-B-TITLE',
      'EDGE-B-DETAIL-TIMEZONE',
      'EDGE-S2-RETURN-A'
    ],
    text: 'Facts recorded out of scripted order.',
    nextAction: 'EDGE-S2-NEXT-A-TEST'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('ordering violated')))
})