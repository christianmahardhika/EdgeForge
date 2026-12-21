import test from 'node:test'
import assert from 'node:assert/strict'
import {buildManifest,reconcile,checkpoint,loadCheckpoint,launchGate} from './run-campaign.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const base={suiteVersion:'x',model:'local',cells:[{h:'H1',caseId:'S2',arm:'raw',replicate:0},{h:'H1',caseId:'S2',arm:'M',replicate:0}],budget:{tokens:100}}
test('campaign rejects duplicate cells and preserves missing cells',()=>{assert.throws(()=>buildManifest({...base,cells:[...base.cells,base.cells[0]]}),/duplicate/);const m=buildManifest(base);const row={...m.cells[0],suiteVersion:m.suiteVersion,model:m.model,manifestDigest:m.digest,inputTokens:1,outputTokens:2};const r=reconcile(m,[row]);assert.equal(r.executed,1);assert.equal(r.missing.length,1);assert.equal(r.complete,false)})
test('campaign rejects invalid, duplicate and changed-manifest records',()=>{const m=buildManifest(base);const row={...m.cells[0],suiteVersion:m.suiteVersion,model:m.model,manifestDigest:m.digest,inputTokens:1,outputTokens:2};const r=reconcile(m,[row,row,{...row,manifestDigest:'changed'}]);assert.equal(r.duplicates.length,1);assert.equal(r.invalid.length,1)})
test('launch gate requires approved loopback digest',()=>{const m=buildManifest(base);assert.equal(launchGate({manifest:m,approvedDigest:m.digest}),true);assert.throws(()=>launchGate({manifest:m,approvedDigest:'bad'}),/digest/);assert.throws(()=>launchGate({manifest:m,approvedDigest:m.digest,backend:'https://remote'}),/loopback/)})
test('checkpoint resumes atomically',()=>{const dir=mkdtempSync(join(tmpdir(),'campaign-'));try{const p=join(dir,'state.json');checkpoint(p,{cursor:2,records:[{id:1}]});assert.deepEqual(loadCheckpoint(p),{cursor:2,records:[{id:1}]})}finally{rmSync(dir,{recursive:true,force:true})}})
test('changing a budget after approval invalidates the launch digest', () => {
  const m = buildManifest(base)
  assert.throws(()=>launchGate({manifest:{...m,budget:{tokens:999}},approvedDigest:m.digest}),/digest/)
  assert.throws(()=>launchGate({manifest:m,approvedDigest:m.digest,backend:'http://127.0.0.1:8080@remote.invalid'}),/loopback/)
})
