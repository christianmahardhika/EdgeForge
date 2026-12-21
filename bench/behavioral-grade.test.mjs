import test from 'node:test'
import assert from 'node:assert/strict'
import {gradeBehavioral,assertEvidence} from './behavioral-grade.mjs'
test('behavioral grader rejects transport-only records',()=>{const r=gradeBehavioral({hypothesis:'H6',modelRecord:{sanitized:true,outcome:'parsed'},execution:{trusted:false}});assert.equal(r.verdict,'INCONCLUSIVE');assert.match(r.reasons.join(','),/transport-only/);assert.equal(r.firstPatch,null)})
test('behavioral grader supports trusted independent execution',()=>{const r=assertEvidence({hypothesis:'H6',modelRecord:{sanitized:true,behavioral:true},execution:{trusted:true,pass:true,diagnosis:true,firstPatch:false,finalPatch:true}});assert.equal(r.verdict,'SUPPORTED');assert.equal(r.firstPatch,false)})
