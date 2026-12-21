import test from 'node:test'
import assert from 'node:assert/strict'
import {driverDefinitions,validateDriverRegistry} from './driver-registry.mjs'
test('driver registry names modules exports and schemas',async()=>{const result=await validateDriverRegistry();assert.equal(result.valid,true,result.errors.join(','));for(const definition of Object.values(driverDefinitions()))assert.ok(definition.module&&definition.export&&definition.schema.length)})
test('registry covers all ten hypotheses',()=>assert.equal(Object.keys(driverDefinitions()).sort().join(','),'H1,H10,H2,H3,H4,H5,H6,H7,H8,H9'))
