import test from 'node:test'
import assert from 'node:assert/strict'
import {executableMatrix,validateDrivers,drivers} from './campaign-drivers.mjs'
test('every hypothesis cell has an explicit driver',()=>{const m=executableMatrix({model:'local'});assert.equal(Object.keys(drivers).length,10);assert.equal(validateDrivers(m),true);assert.equal(m.cells.every(c=>typeof c.driver==='string'),true)})
test('driver validation rejects drift',()=>{const m=executableMatrix({model:'local'});m.cells[0].driver='wrong';assert.throws(()=>validateDrivers(m),/missing driver/)})
