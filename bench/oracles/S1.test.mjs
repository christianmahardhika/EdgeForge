// bench/oracles/S1.test.mjs
// Acceptance coverage for scenario S1 (card J02): one good and one wrong artifact.
// Pure predicates only: the oracle receives the artifact as data, no run-dir I/O.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { oracleS1 } from './S1.mjs'

const loadCase = () => JSON.parse(readFileSync(new URL('../cases/S1.json', import.meta.url), 'utf8'))

test('S1 case encodes scripted turns and checkable facts with no hidden answers', () => {
  const scenario = loadCase()
  assert.equal(scenario.schema, 1)
  assert.equal(scenario.scenarioId, 'S1')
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
  // every required marker is introduced by a scripted turn, so nothing is hidden
  const wire = scenario.turns.map(turn => turn.text).join('\n')
  for (const marker of [...facts.mustRetain, ...facts.mustExpose]) {
    assert.ok(wire.includes(marker), `${marker} must be introduced by a scripted turn`)
  }
  assert.ok(scenario.expectedObservations && typeof scenario.expectedObservations === 'object')
  assert.equal('verdict' in scenario, false)
  assert.equal('expectedRawOutput' in scenario, false)
})

test('S1 oracle passes the good artifact', () => {
  const scenario = loadCase()
  const result = oracleS1({
    schema: 1,
    scenarioId: 'S1',
    facts: ['EDGE-S1-FMT-UTC', 'EDGE-S1-INPUT-PRESERVED', 'EDGE-S1-TEST-OFFSET', 'EDGE-S1-TEST-IMMUTABILITY'],
    text: 'Formatter emits UTC; the input object is never mutated.',
    nextAction: 'EDGE-S1-NEXT-VERIFY-TESTS'
  }, scenario)
  assert.equal(result.pass, true)
  assert.deepEqual(result.reasons, [])
})

test('S1 oracle fails the wrong artifact and names the violated fact', () => {
  const scenario = loadCase()
  const result = oracleS1({
    schema: 1,
    scenarioId: 'S1',
    facts: ['EDGE-S1-FMT-UTC', 'EDGE-S1-TEST-OFFSET', 'EDGE-S1-TEST-IMMUTABILITY'],
    text: 'Formatter emits UTC.',
    nextAction: 'EDGE-S1-NEXT-VERIFY-TESTS'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('EDGE-S1-INPUT-PRESERVED')))
})