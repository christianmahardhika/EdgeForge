import {buildBehavioralRequest,runBehavioral} from '../run-hypothesis-behavioral.mjs'
import {randomUUID} from 'node:crypto'
import {appendFileSync,mkdirSync} from 'node:fs'
export const H5_H10=Object.freeze(['H5','H8','H9','H10'])
const cases={H5:'H5-5',H8:'S11',H9:'S12',H10:'heldout'}
export function buildRequest(h,arm,caseId=cases[h],options={}) {
  if (!Object.hasOwn(cases,h)) throw new RangeError('unknown hypothesis')
  return buildBehavioralRequest({...options,hypothesis:h,caseId,arm})
}
export function sanitize(row){const keys=['runId','model','h','caseId','arm','inputHash','graderStatus','status','outcome','inputTokens','outputTokens','ms'];return Object.fromEntries(keys.filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]))}
export function record(row,file='bench/out/local-h5-h10.jsonl'){mkdirSync('bench/out',{recursive:true});appendFileSync(file,JSON.stringify(sanitize({...row,runId:row.runId??randomUUID()}))+'\n')}
export async function run({h,arm,caseId=cases[h],...options}={}) {
  if (!Object.hasOwn(cases,h)) throw new RangeError('unknown hypothesis')
  const row=await runBehavioral({...options,hypothesis:h,caseId,arm})
  record({...row,h})
  return row
}
