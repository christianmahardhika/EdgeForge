import test from 'node:test'
import assert from 'node:assert/strict'
import {buildH7Record, createH7Runner} from './s11-loopback.mjs'
const model='strata/qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated#low'
test('H7 record separates policy probe and observation',()=>{const row=buildH7Record({variant:'a',policy:'distinguish-causes',probe:'jobs',observed:2,model});assert.equal(row.policy,'distinguish-causes');assert.equal(row.probe,'jobs');assert.equal(row.observed,2);assert.equal(row.status,'measured');assert.throws(()=>buildH7Record({policy:'bad'}),RangeError)})
test('H7 runner uses one S11 invocation and sanitized event',()=>{const row=createH7Runner({model,pinnedModel:model}).run('b','neutral','attempts');assert.deepEqual(Object.keys(row).sort(),['arm','caseId','model','observed','policy','probe','runId','status','variant']);assert.equal(row.arm,'raw')})
