import test from 'node:test'
import assert from 'node:assert/strict'
import {gradeH1, H1_ARMS, sanitizeH1} from './local-h1.mjs'
test('H1 grades return, artifact and visibility independently',()=>{assert.deepEqual(H1_ARMS,['raw','masking','selected-evidence']);assert.deepEqual(gradeH1({returns:['AUD-7184','AUD-4831'],artifact:{auditId:'AUD-4831',exportTime:'UTC',uiTime:'local',schemaChanged:false,nextAction:'test UTC export'},visibleIds:['AUD-4831']}),{firstReturn:false,artifactPass:true,visibility:true});assert.equal(gradeH1({returns:[]}).firstReturn,null)})
test('H1 sanitization removes prompt, expected answer and raw output',()=>{const row=sanitizeH1({prompt:'secret',expected:{auditId:'AUD-4831'},output:'private',arm:'raw'});assert.deepEqual(row,{arm:'raw'});assert.doesNotMatch(JSON.stringify(row),/AUD-4831|secret|private/)})
