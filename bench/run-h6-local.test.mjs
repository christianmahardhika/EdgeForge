import test from 'node:test'
import assert from 'node:assert/strict'
import {buildH6Request, sanitizeH6} from './run-h6-local.mjs'
const model='qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated'
test('H6 builds one pinned local request per arm without oracle fields',()=>{for(const arm of ['raw','divergence']){const q=buildH6Request(model,'a',arm);assert.equal(q.model,model);assert.match(q.messages[0].content,/Return JSON/);assert.doesNotMatch(q.messages[0].content,/duplicate-dispatch|worker-retry/) }assert.throws(()=>buildH6Request('other','a','raw'),RangeError)})
test('H6 sanitizes prompt response trace and oracle',()=>{assert.deepEqual(sanitizeH6({model,status:'measured',prompt:'x',response:'y',trace:'z',oracle:'q'}),{model,status:'measured'})})
