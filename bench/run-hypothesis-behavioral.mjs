import {createHash,randomUUID} from 'node:crypto'
import {fixturePrompt} from './task-catalog.mjs'
import {CODEX_ENDPOINT,CODEX_MODEL,runCodex,validateOmniRoute} from './adapters/omniroute-codex.mjs'

export const MODEL=CODEX_MODEL

export function buildBehavioralRequest(cell, {model=MODEL}={}) {
  return {model,messages:[{role:'user',content:fixturePrompt(cell)}],temperature:0,max_tokens:2048,stream:false}
}

// Only the submitted prompt and transport are checked here, not patch correctness.
export async function runBehavioral({endpoint=CODEX_ENDPOINT,model=MODEL,validate=validateOmniRoute,...cell}) {
  validate(endpoint)
  const body=buildBehavioralRequest(cell,{model})
  const result=await runCodex({endpoint,cell,prompt:body.messages[0].content,model,maxTokens:body.max_tokens})
  return {...result,hypothesis:cell.hypothesis,caseId:cell.caseId,arm:cell.arm}
}
