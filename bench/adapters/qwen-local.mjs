import {createHash, randomUUID} from 'node:crypto'
import {appendFileSync, mkdirSync} from 'node:fs'
import {observeProbe, selectProbe} from '../fixtures/S11.mjs'
import {gradeInterpretation, gradeProbe} from '../oracles/S11.mjs'

const MODEL='openrouter/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free'
function body(content) {
  return {model:MODEL,messages:[{role:'user',content}],temperature:0,max_tokens:512,stream:false}
}

export function buildH7Request(variant, policy) {
  if (!['a','b'].includes(variant)) throw new RangeError('invalid H7 variant')
  const {symptom, prompt, menu} = selectProbe(policy)
  return body(`${symptom} Possible causes: duplicate dispatch or worker retry. ${prompt} ${JSON.stringify(menu)} Return JSON with only probe.`)
}

export function buildInterpretation(variant, probe) {
  return body(`${JSON.stringify(observeProbe(variant, probe))} Return JSON with cause (lowercase hyphenated), probe and observed.`)
}

function usage(response) {
  if (response?.model !== MODEL) throw new Error('model-mismatch')
  const {prompt_tokens:inputTokens, completion_tokens:outputTokens} = response.usage ?? {}
  if (![inputTokens, outputTokens].every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error('missing-usage')
  return {inputTokens, outputTokens}
}

function parse(response) {
  try { return JSON.parse(response.choices?.[0]?.message?.content) } catch { return null }
}

export function parseH7Response(response, variant, {probe}) {
  const answer = parse(response)
  const supplied = observeProbe(variant, probe)
  const interpretationCorrect = answer?.probe === probe && answer.observed === supplied.observed &&
    gradeInterpretation(answer.cause, supplied, variant).pass
  return {status:'measured', ...usage(response), probeValid:gradeProbe(probe).pass, interpretationCorrect,
    outcome:!answer ? 'invalid-json' : interpretationCorrect ? 'exact' : 'incorrect'}
}

export function sanitizeH7(row) {
  const keys=['runId','model','variant','arm','status','outcome','probeValid','interpretationCorrect','inputTokens','outputTokens','ms','calls','inputHash']
  return Object.fromEntries(keys.filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]))
}

export function recordH7(row,file='bench/out/local-h7.jsonl') {
  mkdirSync('bench/out',{recursive:true})
  appendFileSync(file,JSON.stringify(sanitizeH7(row))+'\n')
}

export function validateLoopback(endpoint) {
  const target = new URL(endpoint)
  if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1' || target.pathname !== '/v1' || target.username || target.password || target.search || target.hash) throw new Error('invalid loopback')
}

export async function runH7({variant,arm,policy=arm,endpoint='http://127.0.0.1:8080/v1'}={}) {
  if (arm && policy !== arm) throw new Error('policy mismatch')
  validateLoopback(endpoint)
  const started = performance.now()
  const requests = []
  async function request(payload) {
    requests.push(payload)
    const r = await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(120000),headers:{'content-type':'application/json','x-omniroute-no-memory':'true'},body:JSON.stringify(payload)})
    if (!r.ok) throw new Error(`http-${r.status}`)
    return r.json()
  }
  const first = await request(buildH7Request(variant,policy))
  const totals = usage(first)
  const selected = parse(first)?.probe
  let result = {status:'measured', outcome:'invalid-probe',probeValid:false,interpretationCorrect:null,...totals}
  if (['jobs','attempts','charges'].includes(selected)) {
    result = parseH7Response(await request(buildInterpretation(variant,selected)),variant,{probe:selected})
    result.inputTokens += totals.inputTokens
    result.outputTokens += totals.outputTokens
  }
  const row = {...result,runId:randomUUID(),model:MODEL,variant,arm:policy,ms:Math.round(performance.now()-started),
    calls:requests.length,inputHash:createHash('sha256').update(JSON.stringify(requests)).digest('hex')}
  recordH7(row)
  return row
}
