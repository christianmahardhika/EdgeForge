import test from 'node:test'
import assert from 'node:assert/strict'
import {buildResearchMatrix,validateResearchMatrix,HYPOTHESES} from './campaign-matrix.mjs'
test('reviewed matrix contains contrasts for every H1-H10',()=>{const m=buildResearchMatrix({model:'qwen-local'});assert.equal(Object.keys(HYPOTHESES).length,10);assert.equal(m.cells.length>20,true);assert.equal(validateResearchMatrix(m),true);assert.equal(new Set(m.cells.map(c=>c.arm)).has('baseline'),false)})
test('matrix rejects duplicate cells and missing arms',()=>{const m=buildResearchMatrix({model:'qwen-local'});assert.throws(()=>validateResearchMatrix({...m,cells:[...m.cells,m.cells[0]]}),/duplicate/);assert.throws(()=>validateResearchMatrix({...m,cells:m.cells.filter(c=>!(c.h==='H1'&&c.arm==='native'))}),/missing arm/)})
test('one missing twin or a whole lost replicate cannot silently pass the matrix gate', () => {
  const m = buildResearchMatrix({model:'local',replicates:2})
  for (const cells of [m.cells.slice(1),m.cells.filter(x=>x.replicate===0)]) {
    assert.throws(()=>validateResearchMatrix({...m,cells}),/missing/)
  }
  assert.throws(()=>validateResearchMatrix({...m,budget:{tokens:1,ms:1}}),/digest/)
})
