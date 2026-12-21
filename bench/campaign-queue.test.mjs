import test from 'node:test'
import assert from 'node:assert/strict'
import {buildQueue,nextReady,transition,queueSummary} from './campaign-queue.mjs'
test('queue covers every H1-H10 cell in deterministic order',()=>{const q=buildQueue();assert.equal(q.length,35);assert.equal(new Set(q.map(x=>x.h)).size,10);assert.equal(q[0].queueId,'Q01');assert.equal(nextReady(q).queueId,'Q01')})
test('queue requires terminal evidence status and prevents rerun',()=>{const q=buildQueue();transition(q,'Q01','blocked',{reason:'missing driver'});assert.equal(q[0].attempts,1);assert.equal(nextReady(q).queueId,'Q02');assert.throws(()=>transition(q,'Q01','measured'),/already terminal/);assert.equal(queueSummary(q).blocked,1)})
