import {createHash,randomUUID} from 'node:crypto'

export const CODEX_MODEL='codex/gpt-6-luna-low'
export const CODEX_ENDPOINT='http://127.0.0.1:20129/v1'
export const MODEL_PROVIDER='codex'
// The gateway may normalize this explicitly declared alias; no family inference.
export const DECLARED_MODEL_ALIASES=Object.freeze({[CODEX_MODEL]:new Set([CODEX_MODEL,'gpt-6-luna'])})

export function validateOmniRoute(endpoint) {
  const url=new URL(endpoint)
  if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||!url.port||url.username||url.password) throw new Error('OmniRoute endpoint must be loopback HTTP')
}

export function buildCodexRequest(cell, prompt, {model=CODEX_MODEL,maxTokens=2048}={}) {
  return {model,messages:[{role:'user',content:prompt}],temperature:0,max_tokens:maxTokens,stream:false}
}

export async function runCodex({endpoint=CODEX_ENDPOINT,cell,prompt,model=CODEX_MODEL,maxTokens=2048,apiKey=process.env.OMNIROUTE_API_KEY}) {
  validateOmniRoute(endpoint)
  const body=buildCodexRequest(cell,prompt,{model,maxTokens})
  const started=performance.now()
  const headers={'content-type':'application/json','x-omniroute-no-memory':'true'}
  if (apiKey) headers.authorization=`Bearer ${apiKey}`
  const response=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(180000),headers,body:JSON.stringify(body)})
  const out=await response.json().catch(()=>({}))
  if(!response.ok) throw new Error(`http-${response.status}:${out.error?.message??'unknown'}`)
  const returnedModel=out.model??null
  if(!DECLARED_MODEL_ALIASES[model]?.has(returnedModel)) throw new Error('model-mismatch')
  const usage=out.usage??{}
  if(![usage.prompt_tokens,usage.completion_tokens].every(n=>Number.isSafeInteger(n)&&n>=0)) throw new Error('missing-usage')
  const choice=out.choices?.[0], content=String(choice?.message?.content??'')
  let parsed=false
  try { const value=JSON.parse(content.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'')); parsed=Boolean(value&&typeof value==='object'&&!Array.isArray(value)) } catch {}
  return {runId:randomUUID(),provider:MODEL_PROVIDER,model,requestedModel:model,returnedModel:out.model??null,endpointClass:'hosted',inputHash:createHash('sha256').update(prompt).digest('hex'),status:'measured',outcome:parsed?'parsed':'invalid-json',graderStatus:'UNGRADED',inputTokens:usage.prompt_tokens,outputTokens:usage.completion_tokens,finishReason:choice?.finish_reason??null,content,contentPresent:Boolean(content),ms:Math.round(performance.now()-started)}
}
