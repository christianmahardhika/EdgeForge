#!/usr/bin/env node
import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createH10Runner} from './fixtures/H10.runner.mjs'
import {scoreH10} from './oracles/H10.mjs'

const OUTCOME=new Set(['pass','fail','unfinished'])
export function loadPairs(path='bench/out/h10-pairs.jsonl') {
  if (!existsSync(path)) return {path, pairs:[], digest:null}
  const allowed=new Set(['HP1','HP2','HP3','HE1','HE2','HE3'])
  const lines=readFileSync(path,'utf8').split(/\r?\n/).filter(Boolean)
  const pairs=lines.map((line,i)=>{let x;try{x=JSON.parse(line)}catch{throw new Error(`invalid-json-line-${i+1}`)}
    if(!allowed.has(x.taskId)) throw new Error(`unknown-holdout-task-${i+1}`)
    if(!x.taskId||!x.seed||!OUTCOME.has(x.native)||!OUTCOME.has(x.challenger)) throw new Error(`invalid-pair-${i+1}`)
    if(x.native==='unfinished'||x.challenger==='unfinished') throw new Error(`unfinished-pair-${i+1}`)
    return {taskId:String(x.taskId),seed:Number(x.seed),native:x.native,challenger:x.challenger}
  })
  return {path,pairs,digest:createHash('sha256').update(lines.join('\n')+'\n').digest('hex')}
}
export function gradeH10({pairs=[]}={}) {
  const runner=createH10Runner(), state=runner.start('heldout','frozen-challenger')
  for(const p of pairs) runner.record(state,p)
  const records=runner.records(state)
  const nativeFailures=records.filter(x=>x.native==='fail').length
  const nativeSuccesses=records.filter(x=>x.native==='pass').length
  const rescues=records.filter(x=>x.native==='fail'&&x.challenger==='pass').length
  const harms=records.filter(x=>x.native==='pass'&&x.challenger==='fail').length
  const score=scoreH10({rescues,nativeFailures,harms,nativeSuccesses})
  return {pairs:records.length,score,gate:records.length>0&&score.valid?'MEASURED':'BLOCKED',records}
}
if(import.meta.url===`file://${process.argv[1]}`){const loaded=loadPairs(process.argv[2]);console.log(JSON.stringify({...loaded,...gradeH10(loaded)},null,2))}
