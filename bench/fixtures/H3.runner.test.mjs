import test from 'node:test'
import assert from 'node:assert/strict'
import {createH3Runner} from './H3.runner.mjs'

test('H3 runner creates isolated workspace and emits sanitized recheck events', () => {
  const runner = createH3Runner({parent: 'bench/out'})
  const state = runner.start('dependency')
  assert.notEqual(state.workspace, undefined)
  assert.equal(runner.recheck(state, {scope:'targeted', files:['shared.json'], ownership:'known'}).type, 'recheck')
  assert.throws(() => runner.recheck(state, {scope:'targeted', files:['../secret'], ownership:'unknown'}))
  assert.deepEqual(runner.events(state), [{type:'recheck', scope:'targeted', files:['shared.json'], ownership:'known'}])
})

test('H3 requires full recheck for unknown ownership and does not retain arbitrary records', () => {
  const runner = createH3Runner()
  const state = runner.start('unknown')
  const event = runner.recheck(state, {scope:'full', files:[], ownership:'unknown', secret:'drop'})
  assert.deepEqual(event, {type:'recheck', scope:'full', files:[], ownership:'unknown'})
  assert.throws(() => runner.recheck(state, {scope:'targeted', files:['shared.json'], ownership:'unknown'}))
})
