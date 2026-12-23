import test from 'node:test'
import assert from 'node:assert/strict'
import {createH10Runner} from './H10.runner.mjs'
test('H10 stores paired sanitized outcomes',()=>{const r=createH10Runner();const s=r.start('S11','case-1');r.record(s,{native:'fail',challenger:'pass'});assert.deepEqual(r.records(s),[{type:'paired-outcome',native:'fail',challenger:'pass'}])})
