import {validateLoopback} from './adapters/qwen-local.mjs'
import {createHash, randomUUID} from 'node:crypto'
import {appendFileSync, mkdirSync} from 'node:fs'
import {diagnosticArms, singleChargeReference} from './fixtures/S11.mjs'
import {correctCause} from './oracles/S11.mjs'
import {readFileSync} from 'node:fs'

const pinned='openrouter/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free'
export const H6_ARMS=Object.freeze(['raw','divergence'])
const publicTrace=JSON.parse(readFileSync(new URL('./cases/S11.json',import.meta.url),'utf8'))
export function buildH6Request(model,variant,arm){
  const legacy='qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated'
  if (![pinned,legacy].includes(model) || !H6_ARMS.includes(arm)) throw new RangeError('invalid H6 request')
  const visible = diagnosticArms(variant)[arm]
  const label = arm === 'raw' ? 'Replay' : 'First deviation from the reference'
  const content = `${publicTrace.symptom} Reference: ${JSON.stringify(singleChargeReference)}. ${label}: ${JSON.stringify(visible)}. Return JSON with only cause as a lowercase hyphenated label or uncertain.`
  return {model,messages:[{role:'user',content}],temperature:0,max_tokens:512,stream:false}
}

export function gradeH6(content, variant) {
  let answer
  try { answer = JSON.parse(content) } catch { return {pass:false,outcome:'invalid-json'} }
  const pass = correctCause(answer?.cause, variant)
  return {pass, outcome:pass ? 'diagnosis-correct' : 'diagnosis-incorrect'}
}
export function sanitizeH6(row){const fields=['runId','model','variant','arm','status','inputTokens','outputTokens','ms','calls','pass','outcome','inputHash'];return Object.fromEntries(fields.filter(key=>Object.hasOwn(row,key)).map(key=>[key,row[key]]))}
export function recordH6(row,file='bench/out/local-h6.jsonl'){mkdirSync('bench/out',{recursive:true});appendFileSync(file,JSON.stringify(sanitizeH6({...row,runId:row.runId??randomUUID(),inputHash:createHash('sha256').update(JSON.stringify(row.input??'')).digest('hex')}))+'\n')}
export async function runH6({model=pinned,variant,arm,endpoint='http://127.0.0.1:8080/v1'}={}){
 validateLoopback(endpoint)
 const body=buildH6Request(model,variant,arm);const start=performance.now();const r=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(120000),headers:{'content-type':'application/json','x-omniroute-no-memory':'true'},body:JSON.stringify(body)});if(!r.ok)throw new Error(`http-${r.status}`);const out=await r.json();if(out.model!==model)throw new Error('model-mismatch');const u=out.usage??{};if(!Number.isSafeInteger(u.prompt_tokens)||!Number.isSafeInteger(u.completion_tokens)||u.prompt_tokens<0||u.completion_tokens<0)throw new Error('missing-usage');const row={runId:randomUUID(),model,variant,arm,status:'measured',inputTokens:u.prompt_tokens,outputTokens:u.completion_tokens,ms:Math.round(performance.now()-start),calls:1,...gradeH6(out.choices?.[0]?.message?.content,variant)};recordH6({...row,input:body});return row}
