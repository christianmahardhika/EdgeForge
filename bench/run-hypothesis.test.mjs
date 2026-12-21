import test from 'node:test'
import assert from 'node:assert/strict'
import {buildBehavioralRequest} from './run-hypothesis-behavioral.mjs'
import {buildNativeSpec} from './run-hypothesis-native.mjs'
test('behavioral runner pins local Qwen and task fields',()=>{const r=buildBehavioralRequest({hypothesis:'H6',caseId:'S11-a',arm:'raw',task:'diagnose'});assert.match(r.model,/qwen4/);assert.match(r.messages[0].content,/H6/)})
import {prepareNativeMatrix} from './run-hypothesis-native.mjs'
import {HYPOTHESES} from './campaign-matrix.mjs'

test('offline native plans cover all cases once per replicate without invented measurements', () => {
  const rows = prepareNativeMatrix(2)
  for (const [hypothesis, {cases}] of Object.entries(HYPOTHESES)) {
    const group = rows.filter(r => r.hypothesis === hypothesis)
    assert.equal(group.length, cases.length * 2)
    for (const id of cases) assert.deepEqual(group.filter(r => r.caseId === id).map(r => r.replicate), [0,1])
  }
  for (const row of rows) {
    assert.equal(row.status, 'BLOCKED')
    assert.equal(row.arm, 'native')
    for (const key of ['endpoint','inputTokens','hiddenGrade','pass']) assert.ok(!(key in row))
  }
})
test('native preflight rejects unsupported endpoints, invalid cases and budgets', () => {
  const spec = {hypothesis:'H6',caseId:'S11-a',budget:{tokens:2048,ms:120000}}
  for (const change of [{endpoint:'http://127.0.0.1:4096'}, {caseId:'S2'}, {budget:{tokens:0,ms:1}}]) {
    assert.throws(() => buildNativeSpec({...spec,...change}))
  }
})
