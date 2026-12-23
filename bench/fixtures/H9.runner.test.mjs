import test from 'node:test'
import assert from 'node:assert/strict'
import {createH9Runner} from './H9.runner.mjs'
test('H9 requires full recheck for unknown ownership',()=>{const r=createH9Runner();const s=r.start('unknown');assert.throws(()=>r.recheck(s,{scope:'targeted',ownership:'unknown',files:[]}),Error);r.recheck(s,{scope:'full',ownership:'unknown',files:['shared.json']});assert.equal(r.events(s).length,1)})
