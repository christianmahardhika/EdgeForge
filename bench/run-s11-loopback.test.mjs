import test from 'node:test'
import assert from 'node:assert/strict'
import {buildS11LoopbackCommand, createS11LoopbackRunner, sanitizeLoopbackRecord} from './run-s11-loopback.mjs'
const model='strata/qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated#low'
test('S11 loopback command pins one local arm without fallback or retry',()=>{assert.deepEqual(buildS11LoopbackCommand({variant:'a',arm:'raw',model,pinnedModel:model}),{variant:'a',arm:'raw',model,endpoint:'http://127.0.0.1:8080/v1',retries:0,fallback:false});assert.throws(()=>buildS11LoopbackCommand({variant:'a',arm:'raw',model:'other',pinnedModel:model}),RangeError)})
test('S11 loopback runner emits sanitized numeric record',()=>{const row=createS11LoopbackRunner({model,pinnedModel:model}).run('b','divergence');assert.deepEqual(Object.keys(row).sort(),['arm','caseId','inputTokens','model','outputTokens','status','variant']);assert.equal(row.status,'ready');assert.equal(row.inputTokens,0)})
test('sanitizer excludes prompt response replay and oracle',()=>{assert.deepEqual(sanitizeLoopbackRecord({caseId:'S11',variant:'a',arm:'raw',model,status:'measured',inputTokens:1,outputTokens:2,prompt:'x',response:'y',oracle:'z'}),{caseId:'S11',variant:'a',arm:'raw',model,status:'measured',inputTokens:1,outputTokens:2})})
