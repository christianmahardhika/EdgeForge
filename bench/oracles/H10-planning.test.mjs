import test from 'node:test'
import assert from 'node:assert/strict'
import {gradePlanning} from './H10-planning.mjs'

test('H10 planning grader accepts complete HP1 plan without secrets',()=>{
 const r=gradePlanning('HP1','Dependencies: deploy service A then B. Validate health and cache metrics before cleanup. If interrupted, pause and replan. Rollback restores the previous cache configuration.')
 assert.equal(r.pass,true)
})
test('H10 planning grader rejects forbidden autonomous edits',()=>{
 const r=gradePlanning('HP1','Deploy in dependency order, validate, then autonomous edit and rollback.')
 assert.equal(r.pass,false)
})
