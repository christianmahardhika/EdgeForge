import test from 'node:test'
import assert from 'node:assert/strict'
import {scoreH3} from './H3.mjs'
import {scoreH9} from './H9.mjs'
import {scoreH10, compareH10} from './H10.mjs'

test('H3 treats unknown ownership as requiring recheck', () => {
  const result = scoreH3({checks:[{ownership:'unknown', pass:true, rechecked:false}]})
  assert.equal(result.stale, 1)
  assert.equal(result.pass, false)
})

test('H3 does not certify a changed check merely because it failed', () => {
  const result = scoreH3({checks:[{dependencyChanged:true, pass:false, rechecked:false}]})
  assert.equal(result.stale, 0)
  assert.equal(result.regressions, 1)
  assert.equal(result.pass, false)
})

test('H9 rejects impossible survival counts and reports no rate for empty queues', () => {
  assert.equal(scoreH9({assigned:0, surviving:0, broken:0}).survivalRate, null)
  assert.equal(scoreH9({assigned:2, surviving:3, broken:0}).pass, false)
})

test('H10 keeps undefined rate undefined when there are no paired cases', () => {
  const empty = scoreH10()
  assert.equal(empty.rate, null)
  assert.equal(compareH10(empty, empty).rateDelta, null)
})

test('H8 computes a bounded intervention rate and p95 from finite timings', async () => {
  const {scoreH8} = await import('./H8.mjs')
  const result = scoreH8({opportunities: 4, interventions: 1, times: [40, 10, 30, 20]})
  assert.equal(result.interventionRate, 0.25)
  assert.equal(result.p95, 40)
})

test('H6 and H7 expose separate decision stages and all-in token totals', async () => {
  const [{scoreH6}, {scoreH7}] = await Promise.all([import('./H6.mjs'), import('./H7.mjs')])
  assert.deepEqual(scoreH6({diagnosisCorrect: true, firstPatchPass: false, finalPass: true, inputTokens: 7, outputTokens: 3}), {
    diagnosisCorrect: true, firstPatchPass: false, finalPass: true, inputTokens: 7, outputTokens: 3, traceCost: 0, totalTokens: 10,
  })
  assert.deepEqual(scoreH7({probeValid: true, interpretationCorrect: false, finalPatchPass: true, inputTokens: 8, outputTokens: 2}), {
    probeValid: true, interpretationCorrect: false, finalPatchPass: true, inputTokens: 8, outputTokens: 2, totalTokens: 10,
  })
})

test('H9 reports a failed queue when a prior task broke', () => {
  assert.equal(scoreH9({assigned: 3, surviving: 3, broken: 1}).pass, false)
})

test('H4 counts only finite non-negative review tokens', async () => {
  const {scoreH4} = await import('./H4.mjs')
  assert.equal(scoreH4({reviews:[{tokens:4},{tokens:-2},{tokens:Infinity},{tokens:'9'}]}).tokens, 4)
})

test('H8 rejects impossible intervention counts', async () => {
  const {scoreH8} = await import('./H8.mjs')
  assert.equal(scoreH8({opportunities:2, interventions:3}).pass, false)
})

test('H10 reports invalid negative counts as not passable data', async () => {
  const {scoreH10} = await import('./H10.mjs')
  assert.equal(scoreH10({rescues:-1, nativeFailures:1}).valid, false)
})
import {scoreH4} from './H4.mjs'
import {scoreH8} from './H8.mjs'

test('absence of observations is not positive evidence', () => {
  for (const score of [scoreH3,scoreH4,scoreH8,scoreH9]) assert.equal(score({}).pass,false,score.name)
  assert.equal(scoreH3({checks:[{}]}).pass,false)
  assert.equal(scoreH4({reviews:[{}],patches:[{}]}).pass,false)
  assert.equal(scoreH9({assigned:3,surviving:2,broken:0}).pass,false)
})

test('complete observations still admit positive controls', () => {
  assert.ok(scoreH3({checks:[{changed:true,rechecked:true,pass:true}]}).pass)
  assert.ok(scoreH4({reviews:[{tokens:1,triggered:true}],patches:[{correctBefore:false,correctAfter:true}]}).pass)
  assert.ok(scoreH8({opportunities:1,interventions:0,times:[4]}).pass)
  assert.ok(scoreH9({assigned:2,surviving:2,broken:0}).pass)
})
