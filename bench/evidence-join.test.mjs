import test from 'node:test'
import assert from 'node:assert/strict'
import {joinEvidence} from './evidence-join.mjs'
test('joins an actual model run with trusted execution only',()=>{const r=joinEvidence({runId:'r1',status:'measured',outcome:'parsed',inputTokens:1,outputTokens:2},{trusted:true,diagnosis:true,firstPatch:false,finalPatch:true,pass:true},{hypothesis:'H6'});assert.equal(r.verdict.verdict,'SUPPORTED');assert.equal(r.execution.firstPatch,false)})
test('refuses missing run or untrusted execution',()=>{assert.throws(()=>joinEvidence({status:'measured'},{trusted:true}),/run id/);assert.throws(()=>joinEvidence({runId:'r1'},{trusted:false}),/trusted/)})
