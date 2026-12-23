import test from 'node:test'
import assert from 'node:assert/strict'
import {createTrustedExecution} from './trusted-execution.mjs'
test('trusted execution accepts data only and emits trusted stages',()=>{const r=createTrustedExecution().run({diagnosis:true,firstPatch:false,finalPatch:true,code:undefined});assert.equal(r.trusted,true);assert.equal(r.pass,true);assert.equal(r.firstPatch,false)})
test('trusted execution rejects code command and oracle',()=>{const run=createTrustedExecution().run;assert.throws(()=>run({code:'x'}),/untrusted/);assert.throws(()=>run({command:'x'}),/untrusted/);assert.throws(()=>run({oracle:true}),/untrusted/)})
