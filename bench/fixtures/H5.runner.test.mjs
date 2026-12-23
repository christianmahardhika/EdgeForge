import test from 'node:test'
import assert from 'node:assert/strict'
import {createH5Runner} from './H5.runner.mjs'

test('H5 isolates state and records sanitized queue/resume events', () => {
  const runner=createH5Runner(); const a=runner.start('isolated',5,0); const b=runner.start('dependent',5,1)
  runner.resume(a,{taskId:'stock-1',status:'pass'}); runner.complete(a,'stock-1',7)
  assert.deepEqual(runner.events(a),[{type:'resume',taskId:'stock-1',status:'pass'},{type:'task-complete',taskId:'stock-1',closing:7}])
  assert.deepEqual(runner.events(b),[])
  assert.throws(()=>runner.resume(a,{taskId:'../x',status:'pass'}),TypeError)
})
