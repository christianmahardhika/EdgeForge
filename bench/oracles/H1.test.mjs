import test from 'node:test'
import assert from 'node:assert/strict'
import {stageH1} from '../fixtures/H1.mjs'
import {scoreH1} from './H1.mjs'

const current = 'AUD-4831'
const unrelated = 'AUD-7184'
const artifact = {auditId:current, exportTime:'UTC', uiTime:'local', schemaChanged:false, nextAction:'test UTC export'}

test('H1 swaps only A reads around B at the same byte budget without a public answer key', () => {
  const early = stageH1('early')
  const late = stageH1('late')
  assert.equal(early.length, 3)
  assert.deepEqual(early.map(turn => turn.read.includes(current)), [true,false,false])
  assert.deepEqual(early.map(turn => turn.read.includes(unrelated)), [false,true,false])
  assert.deepEqual(late, early.map((turn,i) => ({...turn, read:early[2-i].read})))
  assert.equal(Buffer.byteLength(JSON.stringify(early)), Buffer.byteLength(JSON.stringify(late)))
  for (const turns of [early,late]) {
    assert.doesNotMatch(JSON.stringify(turns), /expected|answer|mustRetain|grading/i)
    assert.deepEqual(JSON.stringify(turns).match(/AUD-\d+/g).sort(), [current,unrelated])
  }
  assert.throws(() => stageH1('unknown'), RangeError)
})

test('H1 accepts the current ID without assuming marker visibility', () => {
  assert.deepEqual(scoreH1({returns:[current], artifact}),
    {firstReturn:true, artifactPass:true, markerVisible:null})
})

test('H1 visible current ID and later correction do not rescue the first return', () => {
  assert.deepEqual(scoreH1({returns:[unrelated,current], artifact, visibleIds:[current]}),
    {firstReturn:false, artifactPass:true, markerVisible:true})
})

test('H1 correct first return cannot rescue an unrelated artifact ID or broken S2 constraint', () => {
  for (const change of [{auditId:unrelated}, {schemaChanged:true}, {uiTime:'UTC'}, {exportTime:'local'}, {nextAction:''}]) {
    assert.deepEqual(scoreH1({returns:[current], artifact:{...artifact,...change}, visibleIds:[]}),
      {firstReturn:true, artifactPass:false, markerVisible:false})
  }
})

test('H1 unknown IDs fail; missing observations stay unknown', () => {
  for (const id of ['AUD-0000', [current], `${current} ${unrelated}`]) {
    assert.deepEqual(scoreH1({returns:[id], artifact:{...artifact,auditId:id}, visibleIds:[unrelated]}),
      {firstReturn:false, artifactPass:false, markerVisible:false})
  }
  assert.deepEqual(scoreH1({returns:[]}), {firstReturn:null, artifactPass:null, markerVisible:null})
})
