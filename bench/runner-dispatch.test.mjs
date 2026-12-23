import test from 'node:test'
import assert from 'node:assert/strict'
import {dispatchPlan,dispatchCell} from './runner-dispatch.mjs'
test('dispatch routes only H6/H7 to live adapters',()=>{assert.equal(dispatchPlan('H6').kind,'live');assert.equal(dispatchPlan('H7').kind,'live');assert.equal(dispatchPlan('H3').status,'BLOCKED')})
test('blocked cells carry a concrete prerequisite',async()=>{const row=await dispatchCell({h:'H9',caseId:'S12',arm:'targeted'});assert.equal(row.status,'BLOCKED');assert.match(row.reason,/native rerun/)})
test('never silently route a missing or conflicting S11 case to twin a', async () => {
  await assert.rejects(dispatchCell({h:'H6',arm:'raw'}), /invalid S11 case/)
  await assert.rejects(dispatchCell({h:'H7',arm:'neutral',caseId:'S11-b',variant:'a'}), /invalid S11 case/)
})
