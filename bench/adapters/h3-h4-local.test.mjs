import test from 'node:test'
import assert from 'node:assert/strict'
import {buildRequest,grade,sanitize} from './h3-h4-local.mjs'
test('H3/H4 build pinned requests and grade deterministic records',()=>{assert.equal(buildRequest('H3','revision').model,'qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated');assert.equal(typeof grade('H3',{checks:[]}).pass,'boolean');assert.equal(typeof grade('H4',{opportunities:0,interventions:0}).pass,'boolean')})
test('H3/H4 sanitization removes payload',()=>{assert.deepEqual(sanitize({h:'H3',status:'measured',prompt:'secret',output:'private'}),{h:'H3',status:'measured'})})
