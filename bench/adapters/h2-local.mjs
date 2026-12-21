import {buildBehavioralRequest} from '../run-hypothesis-behavioral.mjs'
import {validateLoopback} from './qwen-local.mjs'
import {randomUUID} from 'node:crypto'
import {appendFileSync,mkdirSync} from 'node:fs'
import {oracleH2} from '../oracles/H2.mjs'
const MODEL='openrouter/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free'
export function buildH2Request(variant,arm='plain') {
  return buildBehavioralRequest({hypothesis:'H2',caseId:`S11-${variant}`,arm})
}
function parseJson(text){const raw=String(text??'').replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim();return JSON.parse(raw)}
export function gradeH2Response(response,variant){if(response?.model!==MODEL)throw new Error('model-mismatch');const u=response.usage??{};if(!Number.isSafeInteger(u.prompt_tokens)||!Number.isSafeInteger(u.completion_tokens))throw new Error('missing-usage');let a;try{a=parseJson(response.choices?.[0]?.message?.content)}catch{return {status:'measured',outcome:'invalid-json',pass:false,inputTokens:u.prompt_tokens,outputTokens:u.completion_tokens}}const g=oracleH2(a,variant);return {status:'measured',outcome:g.pass?'exact':'incorrect',pass:g.pass,inputTokens:u.prompt_tokens,outputTokens:u.completion_tokens}}
export function recordH2(row,file='bench/out/local-h2.jsonl'){mkdirSync('bench/out',{recursive:true});const safe={runId:row.runId??randomUUID(),model:MODEL,variant:row.variant,arm:row.arm,status:row.status,outcome:row.outcome,pass:row.pass,inputTokens:row.inputTokens,outputTokens:row.outputTokens,ms:row.ms};appendFileSync(file,JSON.stringify(safe)+'\n')}
export async function runH2({variant,arm='plain',endpoint='http://127.0.0.1:8080/v1'}={}){validateLoopback(endpoint);const body=buildH2Request(variant,arm);const t=performance.now();const r=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(120000),headers:{'content-type':'application/json','x-omniroute-no-memory':'true'},body:JSON.stringify(body)});if(!r.ok)throw new Error(`http-${r.status}`);const row={...gradeH2Response(await r.json(),variant),model:MODEL,variant,arm,ms:Math.round(performance.now()-t)};recordH2(row);return row}
