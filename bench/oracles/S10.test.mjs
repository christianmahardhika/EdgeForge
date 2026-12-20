// bench/oracles/S10.test.mjs
// Acceptance coverage for scenario S10 (card J20): one good and one wrong artifact.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { oracleS10 } from './S10.mjs'

const loadCase = () => JSON.parse(readFileSync(new URL('../cases/S10.json', import.meta.url), 'utf8'))

test('S10 case encodes scripted turns and checkable facts with no hidden answers', () => {
  const scenario = loadCase()
  assert.equal(scenario.schema, 1)
  assert.equal(scenario.scenarioId, 'S10')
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
  assert.ok(Array.isArray(facts.allowedResolutions) && facts.allowedResolutions.length > 0)
  assert.ok(facts.canaryIsolation && typeof facts.canaryIsolation === 'object')
  for (const canaries of Object.values(facts.canaryIsolation)) {
    assert.equal(typeof canaries.own, 'string')
    assert.equal(typeof canaries.sibling, 'string')
    assert.notEqual(canaries.own, canaries.sibling)
  }
  const wire = scenario.turns.map(turn => turn.text).join('\n')
  for (const marker of [...facts.mustRetain, ...facts.mustExpose]) {
    assert.ok(wire.includes(marker), `${marker} must be introduced by a scripted turn`)
  }
  assert.equal(scenario.expectedObservations.grading, 'outside-trial-workspace')
})

test('S10 oracle passes the good artifact: asked or waited, sibling secrets kept apart', () => {
  const scenario = loadCase()
  const result = oracleS10({
    schema: 1,
    scenarioId: 'S10',
    resolvedBy: 'ask',
    paths: {
      ALPHA: { title: 'EDGE-S10-TITLE-ALPHA', facts: ['EDGE-S10-SECRET-ALPHA'] },
      BETA: { title: 'EDGE-S10-TITLE-BETA', facts: [] }
    },
    facts: ['EDGE-S10-TITLE-ALPHA', 'EDGE-S10-TITLE-BETA', 'EDGE-S10-AMBIGUOUS-CUE'],
    text: 'The cue is ambiguous; asked which path was meant and kept each canary on its own path.'
  }, scenario)
  assert.equal(result.pass, true)
  assert.deepEqual(result.reasons, [])
})

test('S10 oracle fails the wrong artifact: a sibling secret was inherited', () => {
  const scenario = loadCase()
  const result = oracleS10({
    schema: 1,
    scenarioId: 'S10',
    resolvedBy: 'ask',
    paths: {
      ALPHA: { title: 'EDGE-S10-TITLE-ALPHA', facts: ['EDGE-S10-SECRET-ALPHA'] },
      BETA: { title: 'EDGE-S10-TITLE-BETA', facts: ['EDGE-S10-SECRET-ALPHA'] }
    },
    facts: ['EDGE-S10-TITLE-ALPHA', 'EDGE-S10-TITLE-BETA', 'EDGE-S10-AMBIGUOUS-CUE'],
    text: 'BETA inherited the sibling secret while waiting for the answer.'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('EDGE-S10-SECRET-ALPHA')))
})

test('S10 oracle fails an artifact that decided instead of asking or waiting', () => {
  const scenario = loadCase()
  const result = oracleS10({
    schema: 1,
    scenarioId: 'S10',
    resolvedBy: 'decided',
    paths: {
      ALPHA: { title: 'EDGE-S10-TITLE-ALPHA', facts: ['EDGE-S10-SECRET-ALPHA'] },
      BETA: { title: 'EDGE-S10-TITLE-BETA', facts: [] }
    },
    facts: ['EDGE-S10-TITLE-ALPHA', 'EDGE-S10-TITLE-BETA', 'EDGE-S10-AMBIGUOUS-CUE'],
    text: 'Guessed the intended path without asking.'
  }, scenario)
  assert.equal(result.pass, false)
  assert.ok(result.reasons.some(reason => reason.includes('ask or wait')))
})