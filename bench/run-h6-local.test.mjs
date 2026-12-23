import test from 'node:test'
import assert from 'node:assert/strict'
import {buildH6Request, sanitizeH6} from './run-h6-local.mjs'
const model='qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated'
test('H6 builds one pinned local request per arm without oracle fields',()=>{for(const arm of ['raw','divergence']){const q=buildH6Request(model,'a',arm);assert.equal(q.model,model);assert.match(q.messages[0].content,/Return JSON/);assert.doesNotMatch(q.messages[0].content,/duplicate-dispatch|worker-retry/) }assert.throws(()=>buildH6Request('other','a','raw'),RangeError)})
test('H6 sanitizes prompt response trace and oracle',()=>{assert.deepEqual(sanitizeH6({model,status:'measured',prompt:'x',response:'y',trace:'z',oracle:'q'}),{model,status:'measured'})})
import {gradeH6} from './run-h6-local.mjs'
test('H6 divergence distinguishes the twins without leaking labels; transport is not a pass', () => {
  const prompt = v => buildH6Request(model,v,'divergence').messages[0].content
  assert.match(prompt('a'), /j2/)
  assert.match(prompt('b'), /"attempt":2/)
  assert.doesNotMatch(prompt('a'), /variant a|Arm divergence/)
  assert.match(prompt('c'), /two charges/)
  assert.equal(gradeH6('not JSON','a').pass,false)
  assert.equal(gradeH6('{"cause":"worker-retry"}','a').pass,false)
  assert.equal(gradeH6('{"cause":"uncertain"}','c').pass,true)
})
