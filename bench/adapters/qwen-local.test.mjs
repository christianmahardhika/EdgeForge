import test from 'node:test'
import assert from 'node:assert/strict'
import {parseH7Response,sanitizeH7} from './qwen-local.mjs'
const model='qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated'
test('H7 parses and grades response without retaining output',()=>{const r=parseH7Response({model,usage:{prompt_tokens:1,completion_tokens:2},choices:[{message:{content:JSON.stringify({cause:'duplicate-dispatch',probe:'jobs',observed:2})}}]},'a',{probe:'jobs'});assert.equal(r.status,'measured');assert.equal(r.interpretationCorrect,true)})
test('H7 rejects model mismatch and sanitizes secrets',()=>{assert.throws(()=>parseH7Response({model:'other'},'a',{probe:'jobs'}),/model-mismatch/);assert.deepEqual(sanitizeH7({model,status:'measured',input:'secret',output:'private'}),{model,status:'measured'})})
