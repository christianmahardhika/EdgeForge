import test from 'node:test'
import assert from 'node:assert/strict'
import {offlineControls} from './offline-controls.mjs'

test('offline controls separate mechanical outcomes from unavailable live effects', () => {
  const r = offlineControls()
  assert.deepEqual(r.H1.map(x=>x.tailContainsId),[false,true])
  assert.deepEqual(r.H2.map(x=>x.equalFacts),[true,true])
  assert.deepEqual(r.H3.map(x=>x.skipPass),[false,true,false])
  assert.deepEqual(r.H4.map(x=>[x.publicPass,x.hiddenPass]),[[true,true],[true,false],[true,false]])
  assert.equal(r.H5.length,12)
  for (const row of r.H5) {
    assert.equal(row.clean,row.size)
    assert.equal(row.broken,row.mode==='dependent'?2:1)
  }
  assert.deepEqual(r.H6.map(x=>x.twinsDiffer),[true,false,true])
  assert.deepEqual(r.H7,['jobs','attempts'])
  assert.deepEqual(r.H8.map(x=>[x.first,x.repeat]),[[false,false],[true,true],[false,true]])
  assert.deepEqual(r.H9.map(x=>[x.checks,x.passed]),[[0,1],[3,3],[2,3]])
  assert.deepEqual(r.H10,{pairs:0,netRate:null})
})
