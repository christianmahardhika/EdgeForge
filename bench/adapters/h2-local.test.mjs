import test from 'node:test'
import assert from 'node:assert/strict'
import {buildH2Request,gradeH2Response} from './h2-local.mjs'
const model='qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated'
test('H2 builds plain and structured requests',()=>{assert.notDeepEqual(buildH2Request('a','plain'),buildH2Request('a','structured'));assert.throws(()=>buildH2Request('x'),RangeError)})
test('H2 grades exact structured response and invalid JSON',()=>{const good={model,usage:{prompt_tokens:1,completion_tokens:1},choices:[{message:{content:JSON.stringify({cause:'duplicate-dispatch',probe:'jobs',observed:2})}}]};assert.equal(gradeH2Response(good,'a').pass,true);assert.equal(gradeH2Response({...good,choices:[{message:{content:'bad'}}]},'a').pass,false)})
