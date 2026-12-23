import {buildBehavioralRequest,runBehavioral} from '../run-hypothesis-behavioral.mjs'
import {randomUUID} from 'node:crypto'

export const LOCAL_MODEL='qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated'
export const LOCAL_ENDPOINT='http://127.0.0.1:8080/v1'

function validateLocal(endpoint) {
  const url=new URL(endpoint)
  if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||url.pathname!=='/v1'||url.username||url.password||url.search||url.hash) throw new Error('local endpoint must be loopback /v1')
}
import {appendFileSync,mkdirSync} from 'node:fs'
import {scoreH3} from '../oracles/H3.mjs'
import {scoreH4} from '../oracles/H4.mjs'
const cases={H3:'S12',H4:'S11-a'}
export function buildRequest(h,arm,caseId=cases[h],options={}) {
  if (!Object.hasOwn(cases,h)) throw new RangeError('unknown hypothesis')
  return buildBehavioralRequest({...options,hypothesis:h,caseId,arm},{model:LOCAL_MODEL})
}
export function grade(h,record){if(h==='H3')return scoreH3(record);if(h==='H4')return scoreH4(record);throw new RangeError('unknown hypothesis')}
export function sanitize(row){const keys=['runId','model','h','caseId','arm','inputHash','graderStatus','status','outcome','inputTokens','outputTokens','ms','valid'];return Object.fromEntries(keys.filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]))}
export function record(row,file='bench/out/local-h3-h4.jsonl'){mkdirSync('bench/out',{recursive:true});appendFileSync(file,JSON.stringify(sanitize({...row,runId:row.runId??randomUUID()}))+'\n')}
export async function run({h,arm,caseId=cases[h],...options}={}) {
  if (!Object.hasOwn(cases,h)) throw new RangeError('unknown hypothesis')
  const row=await runBehavioral({...options,hypothesis:h,caseId,arm,endpoint:options.endpoint??LOCAL_ENDPOINT,model:LOCAL_MODEL,validate:validateLocal})
  record({...row,h})
  return row
}
