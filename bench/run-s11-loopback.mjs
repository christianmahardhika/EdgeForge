import {randomUUID} from 'node:crypto'
import {stageS11} from './fixtures/S11.mjs'

export const S11_ARMS = Object.freeze(['raw','divergence'])
export function buildS11LoopbackCommand({variant, arm, model, pinnedModel}) {
  if (!['a','b','c'].includes(variant) || !S11_ARMS.includes(arm) || model !== pinnedModel) throw new RangeError('invalid S11 loopback request')
  return Object.freeze({variant, arm, model, endpoint:'http://127.0.0.1:8080/v1', retries:0, fallback:false})
}
export function sanitizeLoopbackRecord(record) {
  const {caseId, variant, arm, model, status, inputTokens, outputTokens} = record
  return {caseId, variant, arm, model, status, inputTokens, outputTokens}
}
export function createS11LoopbackRunner({model, localModel=model, pinnedModel=model} = {}) {
  return {run(variant, arm) {
    const command = buildS11LoopbackCommand({variant, arm, model:localModel, pinnedModel})
    const workspace = stageS11(variant)
    try { return sanitizeLoopbackRecord({caseId:'S11', variant, arm, model:command.model, status:'ready', inputTokens:0, outputTokens:0}) }
    finally { /* staging cleanup is owned by the caller's test context */ void workspace }
  }}
}

if (import.meta.url === `file://${process.argv[1]?.replaceAll('\\','/')}`) {
  const args = Object.fromEntries(process.argv.slice(2).reduce((a,x,i,all)=>x.startsWith('--')?(a.push([x.slice(2),all[i+1]]),a):a,[]))
  const model=args.model
  console.log(JSON.stringify(createS11LoopbackRunner({model,pinnedModel:model}).run(args.variant,args.arm)))
}
