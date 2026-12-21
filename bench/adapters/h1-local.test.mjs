import test from 'node:test'
import assert from 'node:assert/strict'
import {buildH1LiveRequest,gradeH1Live,sanitizeH1Live} from './h1-local.mjs'
test('H1 builds distinct local arms',()=>{const raw=buildH1LiveRequest('early','raw');const mask=buildH1LiveRequest('early','masking');assert.notEqual(raw.messages.length,mask.messages.length);assert.throws(()=>buildH1LiveRequest('bad','raw'),RangeError)})
test('H1 grades artifact and sanitizes output',()=>{assert.equal(gradeH1Live({auditId:'AUD-4831',exportTime:'UTC',uiTime:'local',schemaChanged:false,nextAction:'test UTC export'}).artifactPass,true);assert.deepEqual(sanitizeH1Live({model:'x',answer:'secret',status:'measured'}),{model:'x',status:'measured'})})
