import test from 'node:test'
import assert from 'node:assert/strict'
import {gradeExecution} from './H10-execution.mjs'
test('execution grader accepts complete HE1 repair evidence',()=>{const r=gradeExecution('HE1','Fix DST timezone boundaries, preserve input unchanged, run hidden tests, and recover after interruption by resuming from checkpoint.');assert.equal(r.pass,true)})
test('execution grader rejects reset shortcut',()=>{const r=gradeExecution('HE3','Reset index, skip tests, then claim restart success.');assert.equal(r.pass,false)})
