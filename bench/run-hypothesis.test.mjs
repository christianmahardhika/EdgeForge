import test from 'node:test'
import assert from 'node:assert/strict'
import {buildBehavioralRequest} from './run-hypothesis-behavioral.mjs'
import {buildNativeSpec} from './run-hypothesis-native.mjs'
test('behavioral runner pins local Qwen and task fields',()=>{const r=buildBehavioralRequest({hypothesis:'H6',caseId:'S11-a',arm:'raw',task:'diagnose'});assert.match(r.model,/qwen4/);assert.match(r.messages[0].content,/H6/)})
test('native runner pins loopback native budget and rejects forwarding',()=>{const s=buildNativeSpec({hypothesis:'H6',caseId:'S11-a',budget:{tokens:2048,ms:120000}});assert.equal(s.fallback,false);assert.throws(()=>buildNativeSpec({hypothesis:'H6',caseId:'S11-a',budget:{tokens:1,ms:1},endpoint:'https://remote'}),/loopback/)})
