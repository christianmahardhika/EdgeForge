import test from 'node:test'
import assert from 'node:assert/strict'
import {buildManifest} from './run-campaign.mjs'
import {executeCell,campaignState} from './campaign-execution.mjs'
const cell={h:'H1',caseId:'S2',arm:'native',replicate:0},m=buildManifest({cells:[cell],model:'local',budget:{tokens:10}})
test('execution emits sanitized evidence and completion state',()=>{const row=executeCell(m,cell,()=>({status:'measured',inputTokens:1,outputTokens:2,ms:3,outcome:'exact',graderStatus:'PASS',prompt:'secret'}));assert.equal(row.manifestDigest,m.digest);assert.equal(row.prompt,undefined);assert.equal(campaignState(m,[row]).terminal,'COMPLETE')})
test('execution rejects cells outside approved manifest',()=>assert.throws(()=>executeCell(m,{...cell,arm:'other'},()=>({})),/cell/))
test('no transport-only completion, blocked grades, negative usage or invalid time', () => {
  const row = executeCell(m,cell,()=>({status:'measured',inputTokens:1,outputTokens:2,ms:3,outcome:'incorrect'}))
  for (const bad of [{}, {graderStatus:'BLOCKED'}, {graderStatus:'PASS',inputTokens:-1},
    {graderStatus:'PASS',ms:null}, {graderStatus:'PASS',status:'blocked'}]) {
    assert.equal(campaignState(m,[{...row,...bad}]).terminal,'INCOMPLETE')
  }
  assert.equal(campaignState(m,[{...row,graderStatus:'FAIL'}]).terminal,'COMPLETE')
})
