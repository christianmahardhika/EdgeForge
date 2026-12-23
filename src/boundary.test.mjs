import test from 'node:test'
import assert from 'node:assert/strict'
import {classifyBoundary} from './boundary.mjs'
const graph={paths:[{id:'A',title:'Export',parent:null},{id:'B',title:'Docs',parent:'A'},{id:'C',title:'UI',parent:null}]}
test('I01 explicit continue retains active',()=>assert.deepEqual(classifyBoundary('continue A','A',graph),{kind:'continue',suggestion:'A',reason:null}))
test('I02 explicit return retains existing id',()=>assert.equal(classifyBoundary('return to A','B',graph).suggestion,'B'))
test('I03 dependent cue suggests child',()=>assert.equal(classifyBoundary('work on docs','A',graph).suggestion,'B'))
test('I04 independent cue suggests root',()=>assert.equal(classifyBoundary('switch to ui','A',graph).suggestion,'C'))
test('I05 ambiguous title abstains',()=>{const g={paths:[{id:'A',title:'Export',parent:null},{id:'B',title:'UI',parent:null},{id:'C',title:'UI',parent:null}]};assert.equal(classifyBoundary('UI changes','A',g).kind,'abstain')})
