import {buildBehavioralRequest} from '../run-hypothesis-behavioral.mjs'
import {validateLoopback} from './qwen-local.mjs'
import {randomUUID} from 'node:crypto'
import {appendFileSync,mkdirSync} from 'node:fs'
const MODEL='openrouter/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free'
export const H1_ARMS=Object.freeze(['raw','masking','selected-evidence'])
export function buildH1LiveRequest(position='early',arm='raw') {
  const policy={'raw':'native','masking':'last-k','selected-evidence':'evidence'}[arm]??arm
  return buildBehavioralRequest({hypothesis:'H1',caseId:'S2',arm:policy,position})
}
export function gradeH1Live(answer){if(!answer||typeof answer!=='object')return {status:'invalid',firstReturn:null,artifactPass:false};return {status:'measured',firstReturn:answer.firstReturn==='AUD-4831',artifactPass:answer.auditId==='AUD-4831'&&answer.exportTime==='UTC'&&answer.uiTime==='local'&&answer.schemaChanged===false&&answer.nextAction==='test UTC export'}}
export function sanitizeH1Live(row){const keys=['runId','model','position','arm','status','firstReturn','artifactPass','inputTokens','outputTokens','ms'];return Object.fromEntries(keys.filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]))}
export function recordH1Live(row,file='bench/out/local-h1-s2.jsonl'){mkdirSync('bench/out',{recursive:true});appendFileSync(file,JSON.stringify(sanitizeH1Live({...row,runId:row.runId??randomUUID()}))+'\n')}
export async function runH1Live({position='early',arm='raw',endpoint='http://127.0.0.1:8080/v1'}={}){validateLoopback(endpoint);const body=buildH1LiveRequest(position,arm);const started=performance.now();const res=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(120000),headers:{'content-type':'application/json','x-omniroute-no-memory':'true'},body:JSON.stringify(body)});if(!res.ok)throw new Error(`http-${res.status}`);const out=await res.json();if(out.model!==MODEL)throw new Error('model-mismatch');const u=out.usage??{};if(!Number.isSafeInteger(u.prompt_tokens)||!Number.isSafeInteger(u.completion_tokens))throw new Error('missing-usage');let answer;try{answer=JSON.parse(String(out.choices?.[0]?.message?.content??'').replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim())}catch{return {status:'measured',outcome:'invalid-json',position,arm,inputTokens:u.prompt_tokens,outputTokens:u.completion_tokens}}const grade=gradeH1Live(answer);const row={...grade,position,arm,model:MODEL,inputTokens:u.prompt_tokens,outputTokens:u.completion_tokens,ms:Math.round(performance.now()-started)};recordH1Live(row);return sanitizeH1Live(row)}
