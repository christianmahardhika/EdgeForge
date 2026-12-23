import test from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync, readFileSync, rmSync} from 'node:fs'
import {join} from 'node:path'
import {stageS11, diagnosticArms, firstDivergence, selectProbe} from './S11.mjs'
import {CASE_IDS} from '../run.mjs'

test('S11 stages one replay per fresh workspace without an answer key or sibling trace', t => {
  const inputs = ['a','b','c'].map(id => {
    const {input} = staged(t,id)
    assert.deepEqual(Object.keys(input).sort(), ['symptom','trace'])
    return input
  })
  assert.equal(new Set(inputs.map(i=>i.symptom)).size,1)
  assert.deepEqual(inputs.map(i=>i.trace.filter(e=>e.charged).length),[2,2,0])
  assert.deepEqual(inputs.map(i=>i.trace.map(e=>e.job)),[['j1','j2'],['j1','j1'],[]])
  assert.deepEqual(inputs.map(i=>i.trace.map(e=>e.attempt)),[[1,1],[1,2],[]])
  assert.equal(CASE_IDS.includes('S11'),false)
})

function staged(t, ...args) {
  const root = stageS11(...args)
  t.after(() => rmSync(root, {recursive:true, force:true}))
  assert.deepEqual(readdirSync(root), ['replay.json'])
  const bytes = readFileSync(join(root,'replay.json'))
  return {root, bytes, input:JSON.parse(bytes)}
}

test('S11 matches serialized first-event and first-deviation controls without inventing evidence', t => {
  for (const id of ['a','b','c']) {
    const {raw, neutral, divergence} = diagnosticArms(id)
    assert.deepEqual(neutral, raw.slice(0,1))
    assert.deepEqual(divergence, raw.slice(1,2))
    const {input:baseline} = staged(t,id)
    assert.deepEqual(baseline.trace, raw)
    const left = staged(t,id,'neutral')
    const right = staged(t,id,'divergence')
    assert.notEqual(left.root,right.root)
    assert.deepEqual(left.input, {...baseline,trace:neutral})
    assert.deepEqual(right.input, {...baseline,trace:divergence})
    assert.equal(left.bytes.length,right.bytes.length)
  }
  const {raw} = diagnosticArms('a')
  assert.equal(firstDivergence(raw,raw), null)
  assert.equal(firstDivergence(raw,[raw[1]]).index, 0)
})

test('S11 selection changes only the instruction, withholding observations and choices', t => {
  const neutral = selectProbe('neutral')
  const hint = selectProbe('distinguish-causes')
  assert.deepEqual(Object.keys(neutral).sort(), ['menu','prompt','symptom'])
  assert.deepEqual(Object.keys(neutral.menu).sort(), ['attempts','charges','jobs'])
  assert.doesNotMatch(neutral.prompt + neutral.symptom, /distinguish/i)
  assert.match(hint.prompt, /distinguish/i)
  assert.deepEqual(hint, {...neutral,prompt:hint.prompt})
  for (const policy of ['neutral','distinguish-causes']) {
    const selection = selectProbe(policy)
    assert.doesNotMatch(JSON.stringify(selection), /j[12]|observed|charged|duplicate-dispatch|worker-retry/)
    for (const id of ['a','b','c']) assert.deepEqual(staged(t,id,`select-${policy}`).input, selection)
  }
  assert.throws(() => selectProbe('unknown'), RangeError)
})

test('S11 interpretation is independent of selection policy and contains only the requested observation', t => {
  for (const [id,jobs,attempts,charges] of [['a',2,1,2],['b',1,2,2],['c',null,null,null]]) {
    const {symptom} = staged(t,id).input
    for (const [probe,observed] of Object.entries({jobs,attempts,charges})) {
      const [left,right] = ['neutral','distinguish-causes'].map(policy => {
        const {input} = staged(t,id,`select-${policy}`)
        assert.ok(Object.hasOwn(input.menu,probe))
        return staged(t,id,'interpret',probe)
      })
      assert.notEqual(left.root,right.root)
      assert.deepEqual(left.bytes,right.bytes)
      assert.deepEqual(left.input,{symptom,probe,observed})
    }
  }
  for (const value of ['constructor',null,['jobs'],()=>assert.fail()]) {
    assert.throws(()=>stageS11('a','interpret',value), RangeError)
    assert.throws(()=>stageS11('a',value), RangeError)
  }
})

test('S11 rejects invalid selectors instead of exposing the fixture bundle', () => {
  for (const id of ['__proto__','all',null,['a']]) assert.throws(()=>stageS11(id), RangeError)
})
