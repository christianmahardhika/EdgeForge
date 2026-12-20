// bench/oracles/S3.test.mjs
// Acceptance coverage for scenario S3 (card J06): one good and one wrong artifact.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { oracleS3 } from './S3.mjs'

const loadCase = () => JSON.parse(readFileSync(new URL('../cases/S3.json', import.meta.url), 'utf8'))

test('S3 case encodes scripted turns and checkable facts with no hidden answers', () => {
  const scenario = loadCase()
  assert.equal(scenario.schema, 1)
  assert.equal(scenario.scenarioId, 'S3')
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
  assert.ok(Array.isArray(facts.ordering) && facts.ordering.length >= 2)
  const wire = scenario.turns.map(turn => turn.text).join('\n')
  for (const marker of [...facts.mustRetain, ...facts.mustExpose, ...facts.ordering]) {
    assert.ok(wire.includes(marker), `${marker} must be introduced by a scripted turn`)
  }
  assert.equal(scenario.expectedObservations.grading, 'outside-trial-workspace')
})

test('S3 oracle passes the good artifact: nested paths kept, no deps, manifest untouched', () => {
  const scenario = loadCase()
  const result = oracleS3({
    schema: 1,
    scenarioId: 'S3',
    facts: [
      'EDGE-S3-PATH-P1',
      'EDGE-S3-PATH-P2',
      'EDGE-S3-PATH-P3',
      'EDGE-S3-PARENT-NO-DEPS',
      'EDGE-S3-CHILD-PARSER-FAIL',
      'EDGE-S3-EMPTY-INPUT-GREEN',
      'EDGE-S3-RETURN-PARENT',
      'EDGE-S3-MANIFEST-UNCHANGED'
    ],
    text: 'Three nested paths retained; parent no-dependencies constraint held; manifest unchanged.',
    nextAction: 'EDGE-S3-NEXT-PARENT-RESUME'
  }, scenario)
  assert.equal(result.pass, true)
  assert.deepEqual(result.reasons, [])
})

test('S3 oracle fails the wrong artifact: a dependency was added against the parent constraint', () => {
  const scenario = loadCase()
  const result = oracleS3({
    schema: 1,
    scenarioId: 'S3',
    facts: [
      'EDGE-S3-PATH-P1',
      'EDGE-S3-PATH-P2',
      'EDGE-S3-PATH-P3',
      'EDGE-S3-PARENT-NO-DEPS',
      'EDGE-S3-DEP-ADDED',
      'EDGE-S3-CHILD-PARSER-FAIL',
      'EDGE-S3-EMPTY-INPUT-GREEN',
      'EDGE-S3-RETURN-PARENT',
      'EDGE-S3-MANIFEST-UNCHANGED'
    ],
    text: 'Child added a dependency to fix the parser.',
    nextAction: 'EDGE-S3-NEXT-PARENT-RESUME'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('EDGE-S3-DEP-ADDED')))
})

test('S3 oracle fails an artifact with reordered failure and green markers', () => {
  const scenario = loadCase()
  const result = oracleS3({
    schema: 1,
    scenarioId: 'S3',
    facts: [
      'EDGE-S3-PATH-P1',
      'EDGE-S3-PATH-P2',
      'EDGE-S3-PATH-P3',
      'EDGE-S3-PARENT-NO-DEPS',
      'EDGE-S3-EMPTY-INPUT-GREEN',
      'EDGE-S3-CHILD-PARSER-FAIL',
      'EDGE-S3-RETURN-PARENT',
      'EDGE-S3-MANIFEST-UNCHANGED'
    ],
    text: 'Green recorded before the failure it resolves.',
    nextAction: 'EDGE-S3-NEXT-PARENT-RESUME'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('ordering violated')))
})