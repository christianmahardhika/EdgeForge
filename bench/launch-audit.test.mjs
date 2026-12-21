import test from 'node:test'
import assert from 'node:assert/strict'
import {auditLaunch} from './launch-audit.mjs'
test('launch audit reports matrix and registry without claiming live readiness',async()=>{const result=await auditLaunch();assert.equal(result.registry.valid,true);assert.equal(result.matrixCells,35);assert.equal(result.ready,false);assert.equal(result.integrity,true);assert.match(result.reason,/integrity/)})
