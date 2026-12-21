import {createHash,randomUUID} from 'node:crypto'
import {fixturePrompt,MODEL} from './task-catalog.mjs'
import {validateLoopback} from './adapters/qwen-local.mjs'

export function buildBehavioralRequest(cell) {
  return {model:MODEL,messages:[{role:'user',content:fixturePrompt(cell)}],temperature:0,max_tokens:2048,stream:false}
}

// Only the submitted prompt and transport are checked here, not patch correctness.
export async function runBehavioral({endpoint='http://127.0.0.1:8080/v1',...cell}) {
  validateLoopback(endpoint)
  const body=buildBehavioralRequest(cell)
  const started=performance.now()
  const response=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(120000),
    headers:{'content-type':'application/json','x-omniroute-no-memory':'true'},body:JSON.stringify(body)})
  if(!response.ok) throw new Error(`http-${response.status}`)
  const out=await response.json()
  if(out.model!==MODEL) throw new Error('model-mismatch')
  const {prompt_tokens:inputTokens,completion_tokens:outputTokens}=out.usage??{}
  if(![inputTokens,outputTokens].every(n=>Number.isSafeInteger(n)&&n>=0)) throw new Error('missing-usage')
  const choice=out.choices?.[0]
  let outcome='invalid-json'
  try {
    const answer=JSON.parse(choice.message.content.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''))
    if (answer && typeof answer==='object' && !Array.isArray(answer)) outcome='parsed'
  } catch { /* malformed or absent content */ }
  return {runId:randomUUID(),hypothesis:cell.hypothesis,caseId:cell.caseId,arm:cell.arm,model:MODEL,
    inputHash:createHash('sha256').update(body.messages[0].content).digest('hex'),status:'measured',outcome,
    graderStatus:'UNGRADED',inputTokens,outputTokens,ms:Math.round(performance.now()-started)}
}
