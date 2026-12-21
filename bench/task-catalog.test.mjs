import test from 'node:test'
import assert from 'node:assert/strict'
import {taskFor,taskCatalog} from './task-catalog.mjs'
test('catalog has a real public task for every hypothesis',()=>{for(const h of Object.keys(taskCatalog())){const [caseId]=Object.keys(taskCatalog()[h]);assert.ok(taskFor(h,caseId).length>20);}})
test('catalog rejects missing case instead of generic fallback',()=>assert.throws(()=>taskFor('H1','generic'),/missing task/))
