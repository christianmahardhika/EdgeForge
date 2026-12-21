import {createHash, randomUUID} from 'node:crypto'
import {appendFileSync, mkdirSync} from 'node:fs'
import {gradeInterpretation, gradeProbe} from '../oracles/S11.mjs'

const MODEL='qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated'
export function parseH7Response(response, variant, input) {
  if (response?.model !== MODEL) throw new Error('model-mismatch')
  const usage=response.usage??{}
  if(!Number.isSafeInteger(usage.prompt_tokens)||!Number.isSafeInteger(usage.completion_tokens)) throw new Error('missing-usage')
  const content=response.choices?.[0]?.message?.content
  let answer
  try { answer=JSON.parse(content) } catch { return {status:'measured',outcome:'invalid-json',probeValid:false,interpretationCorrect:false,inputTokens:usage.prompt_tokens,outputTokens:usage.completion_tokens} }
  const probeValid=gradeProbe(input.probe).pass
  const interpretationCorrect=gradeInterpretation(answer.cause,{probe:answer.probe,observed:answer.observed},variant).pass
  return {status:'measured',outcome:interpretationCorrect?'exact':'incorrect',probeValid,interpretationCorrect,inputTokens:usage.prompt_tokens,outputTokens:usage.completion_tokens}
}
export function sanitizeH7(row){const keys=['runId','model','variant','arm','status','outcome','probeValid','interpretationCorrect','inputTokens','outputTokens','ms'];return Object.fromEntries(keys.filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]))}
export function recordH7(row,file='bench/out/local-h7.jsonl'){mkdirSync('bench/out',{recursive:true});appendFileSync(file,JSON.stringify(sanitizeH7({...row,runId:row.runId??randomUUID(),inputHash:createHash('sha256').update(JSON.stringify(row.input??'')).digest('hex')}))+'\n')}
export async function runH7({variant,arm,probe='jobs',endpoint='http://127.0.0.1:8080/v1'}={}){const body={model:MODEL,messages:[{role:'user',content:`Return JSON with cause, probe and observed for S11 variant ${variant}. Select a probe from jobs, attempts, charges.`}],temperature:0,max_tokens:512,stream:false};const t=performance.now();const r=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(120000),headers:{'content-type':'application/json','x-omniroute-no-memory':'true'},body:JSON.stringify(body)});if(!r.ok)throw new Error(`http-${r.status}`);const result=parseH7Response(await r.json(),variant,{probe});const row={...result,model:MODEL,variant,arm,ms:Math.round(performance.now()-t),input:body};recordH7(row);return sanitizeH7(row)}
