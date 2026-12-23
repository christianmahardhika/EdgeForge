import test from 'node:test'
import assert from 'node:assert/strict'
import {computeBudget, applyBudget} from './project.mjs'

test('F11/F15 residual budget subtracts each reserve once and reports diagnostic mode', () => {
  const result = computeBudget({context: 100, outputReserve: 20, hostEnvelope: 10, safetyMargin: 5, mandatory: {task: 30}, optional: {map: 10}})
  assert.equal(result.ok, true)
  assert.equal(result.diagnostics.available, 65)
  assert.equal(result.diagnostics.tokenizer, 'diagnostic')
})

test('F12 mandatory overflow is explicit and never truncated', () => {
  assert.equal(computeBudget({context: 10, mandatory: {constraints: 11}}).reason, 'budget-overflow:mandatory')
})

test('F13/F14 drops optional items oldest-first and deduplicates fact ids', () => {
  const result = applyBudget({available: 12, mandatory: {task: 5}, optional: [{id: 'a', cost: 4}, {id: 'a', cost: 4}, {id: 'b', cost: 4}]})
  assert.deepEqual(result.items.map(item => item.id), ['a'])
})

test('F15 no tokenizer reports diagnostic mode', () => {
  assert.equal(applyBudget({available: 5, optional: [{id: 'a', cost: 1}]}).diagnostic, 'diagnostic-no-tokenizer')
})
