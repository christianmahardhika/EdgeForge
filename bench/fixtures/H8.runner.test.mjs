import test from 'node:test'
import assert from 'node:assert/strict'
import {createH8Runner} from './H8.runner.mjs'
test('H8 records policy events without exposing submissions',()=>{const r=createH8Runner();const s=r.start('a');assert.equal(r.intervene(s,{checks:[{charges:2,status:'fail',revision:1},{charges:2,status:'fail',revision:1}]},'triggered'),true);assert.deepEqual(r.events(s)[0],{type:'intervention',policy:'triggered',triggered:true})})
