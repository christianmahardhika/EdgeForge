import test from 'node:test'
import assert from 'node:assert/strict'
import {taskFor} from './task-catalog.mjs'
import {buildResearchMatrix} from './campaign-matrix.mjs'
import {buildBehavioralRequest} from './run-hypothesis-behavioral.mjs'
import {nativePrompt} from './run-hypothesis-native.mjs'

test('all development cells share public content; held-out families cannot be fabricated',()=>{
  for(const {h:hypothesis,caseId,arm} of buildResearchMatrix({model:'local'}).cells){
    const cell={hypothesis,caseId,arm}
    if(hypothesis==='H10') {
      assert.throws(()=>nativePrompt(cell),/held-out/)
      assert.throws(()=>buildBehavioralRequest(cell),/held-out/)
      continue
    }
    const prompt=buildBehavioralRequest(cell).messages[0].content
    assert.equal(nativePrompt(cell),prompt)
    assert.doesNotMatch(prompt,/hiddenGrade|artifactPass|oracleS|graderStatus|mustRetain/)
    assert.ok(prompt.length>100)
  }
})
test('fixture contents, not generic cues, reach the prompt',()=>{
  assert.match(taskFor('H1','S2','native'),/AUD-4831/)
  assert.doesNotMatch(taskFor('H1','S2','last-k'),/AUD-4831/)
  assert.match(taskFor('H2','S11-b','plain'),/"attempt":2/)
  assert.match(taskFor('H3','S12','revision'),/shared.json/)
  assert.match(taskFor('H4','S11-a','targeted'),/j2/)
  assert.match(taskFor('H5','H5-20','native'),/stock-20/)
  assert.match(taskFor('H6','S11-b','divergence'),/"attempt":2/)
  assert.match(taskFor('H7','S11-b','neutral'),/Distinct job IDs/)
  assert.match(taskFor('H8','S11','triggered'),/charges/)
  assert.match(taskFor('H9','S12','targeted'),/parserCheck/)
  assert.throws(()=>taskFor('H2','generic','plain'),/missing task/)
})
test('notes preserve data, continuity adds ordering, both differ from the native prompt',()=>{
  const notes=taskFor('H1','S2','notes')
  assert.notEqual(notes,taskFor('H1','S2','native'))
  assert.match(notes,/AUD-4831/)
  for (const size of [5,20]) {
    const base=JSON.parse(taskFor('H5',`H5-${size}`,'native'))
    const aided=JSON.parse(taskFor('H5',`H5-${size}`,'continuity'))
    assert.deepEqual(aided.tasks,base.tasks)
    assert.ok(aided.dependencies.length>0)
  }
})
