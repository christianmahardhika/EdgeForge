import test from 'node:test'
import assert from 'node:assert/strict'
import {lifecycle, evict, restore} from './lifecycle.mjs'

const graph = () => ({schema: 1, active: 'A', paths: [
  {id:'A', title:'A', parent:null, depends:[], state:'full', lastTurn:10, messageIds:[], waypoint:'wA'},
  {id:'B', title:'B', parent:null, depends:[], state:'full', lastTurn:1, messageIds:[], waypoint:'wB'}
]})

test('G01 counts user turns, not retries', () => {
  const result = lifecycle(graph(), 12, {preserveAfter: 2, archiveAfter: 4, evictAfter: 20})
  assert.equal(result.meta.paths[1].state, 'preserved')
  assert.equal(result.meta.paths[1].age, undefined)
})
test('G02 demotes inactive full and retains waypoint', () => {
  const result = lifecycle(graph(), 12, {preserveAfter: 2, archiveAfter: 20, evictAfter: 30})
  assert.equal(result.meta.paths[1].waypoint, 'wB'); assert.equal(result.meta.paths[1].state, 'preserved')
})
test('G03 archives at equality, not threshold minus one', () => {
  const input = graph(); input.paths[1].state = 'preserved'
  const result = lifecycle(input, 15, {preserveAfter: 2, archiveAfter: 14, evictAfter: 30})
  assert.equal(result.meta.paths[1].state, 'archived')
})
test('G04 rejects inverted thresholds before changing state', () => {
  const input = graph(); const result = lifecycle(input, 12, {preserveAfter: 8, archiveAfter: 4, evictAfter: 9})
  assert.equal(result.meta, null); assert.equal(result.reason, 'inverted-thresholds')
})
test('G05/G06 protect live children and dependencies', () => {
  const input = graph(); input.paths.push({id:'C',title:'C',parent:'B',depends:['A'],state:'preserved',lastTurn:0,messageIds:[],waypoint:'wC'})
  assert.equal(evict(input,'B').reason, 'live-child:B:C'); assert.equal(evict(input,'A').reason, 'live-dependent:A:C')
})
test('G07 evicts eligible leaf while snapshot remains readable', () => {
  const input = graph(); const result = evict(input,'B'); assert.equal(result.meta.paths[1].state,'evicted'); assert.equal(result.snapshot.paths[1].waypoint,'wB')
})
test('G08 restores evicted waypoint with same evidence digest', () => {
  const input = graph(); const removed = evict(input,'B'); const result = restore(removed.meta,'B',removed.snapshot)
  assert.equal(result.meta.paths[1].state,'preserved'); assert.equal(result.evidenceDigest, removed.evidenceDigest)
})
