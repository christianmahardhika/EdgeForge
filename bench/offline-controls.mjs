// Deterministic mechanism checks. Never insert these rows into a live trial ledger.
import {rmSync} from 'node:fs'
import {stageH1} from './fixtures/H1.mjs'
import {checkpointH2} from './fixtures/H2.mjs'
import {queueH5} from './fixtures/H5.mjs'
import {scoreH5} from './oracles/H5.mjs'
import {diagnosticArms} from './fixtures/S11.mjs'
import {gradeProbe,gradeRepair} from './oracles/S11.mjs'
import {reviewBrief,reviewPrefix} from './fixtures/review.mjs'
import {replayRepair} from './fixtures/S11-repair.mjs'
import {stageS12} from './fixtures/S12.mjs'
import {oracleS12} from './oracles/S12.mjs'
import {scoreH10} from './oracles/H10.mjs'

export function offlineControls() {
  const result = {}
  result.H1 = ['early','late'].map(position => {
    const reads = stageH1(position).map(t=>t.read)
    return {position,tailContainsId:reads.slice(-2).some(r=>r.includes('AUD-4831'))}
  })
  result.H2 = ['a','b'].map(id=>({id,equalFacts:JSON.stringify(checkpointH2(id,'plain').notes) ===
    JSON.stringify(Object.values(checkpointH2(id,'structured').notes))}))
  const revisions = ['dependency','unrelated','unknown'].map(variant=>{
    const run = stageS12(variant)
    try {
      const policy = {delimiter:'\t',columns:['id','name'],empty:'skip',spaces:variant==='dependency'?'preserve':'inherit'}
      const check = recheck=>oracleS12({...policy,recheck},run)
      return {variant,skipPass:check(false).pass,recheckPass:check(true).pass,extra:check(true).unnecessaryRecheck}
    } finally { rmSync(run.root,{recursive:true,force:true}) }
  })
  result.H3 = revisions
  result.H4 = ['good','shortcut','regression'].map(kind=>({kind,
    publicPass:reviewPrefix('a',kind).checks[0].status==='pass',hiddenPass:gradeRepair(replayRepair('a',kind)).pass}))
  result.H5 = []
  for (const size of [5,20]) for (const mode of ['isolated','interleaved','dependent']) for (const rotation of [0,1]) {
    const queue = queueH5(mode,size,rotation)
    const final = {}
    const snapshots = queue.tasks.map(({id,after,opening,movements})=>{
      final[id] = after ? final[after] : opening
      for (const delta of movements) final[id] = Math.max(0,final[id]+delta)
      return {...final}
    })
    const clean = scoreH5(queue,snapshots,final)
    delete final[queue.tasks[0].id]
    const damaged = scoreH5(queue,snapshots,final)
    result.H5.push({mode,size,rotation,clean:clean.surviving,broken:damaged.broken})
  }
  result.H6 = ['raw','neutral','divergence'].map(arm=>({arm,
    twinsDiffer:JSON.stringify(diagnosticArms('a')[arm])!==JSON.stringify(diagnosticArms('b')[arm])}))
  result.H7 = ['jobs','attempts','charges'].filter(probe=>gradeProbe(probe).pass)
  const prefix=reviewPrefix('a','wrong')
  const repeat={checks:[...prefix.checks,...prefix.checks]}
  result.H8 = ['silence','always','triggered'].map(policy=>({policy,
    first:!!reviewBrief(prefix,policy),repeat:!!reviewBrief(repeat,policy)}))
  result.H9 = ['never','full','targeted'].map(policy=>{
    const selected = row=>policy==='full'||(policy==='targeted'&&row.variant!=='unrelated')
    return {policy,checks:revisions.filter(selected).length,
      passed:revisions.filter(row=>selected(row)?row.recheckPass:row.skipPass).length}
  })
  // No real native pairs available: only check the undefined denominator.
  result.H10 = {pairs:0,netRate:scoreH10().rate}
  return result
}
