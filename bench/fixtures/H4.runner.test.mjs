import test from 'node:test'
import assert from 'node:assert/strict'
import {createH4Runner} from './H4.runner.mjs'

test('H4 runner accepts ambiguous repair and emits hidden behavior result schema', () => {
  const runner = createH4Runner()
  const state = runner.start('a')
  assert.equal(runner.review(state, 'triggered'), 'counterexample')
  const result = runner.recordBehavior(state, {passed:true, cases:2})
  assert.deepEqual(result, {type:'behavior-result', passed:true, cases:2})
  assert.deepEqual(runner.events(state), [{type:'review', policy:'triggered', prompt:'counterexample'}, result])
})

test('H4 rejects generated code and invalid review policy', () => {
  const runner = createH4Runner(); const state = runner.start('b')
  assert.throws(() => runner.review(state, 'unknown'))
  assert.throws(() => runner.recordBehavior(state, {passed:true, cases:1, code:'x'}))
})
