// One exploratory direct-model probe, separate from native OpenCode trials.
import {execFileSync} from 'node:child_process'
import {appendFileSync, mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createHash, randomUUID} from 'node:crypto'

const [command,...args] = process.argv.slice(2)
const check = command === 'check'
const [model,k,arm] = args
const port = args[check ? 0 : 3] ?? '8080'
const validModel = id => typeof id === 'string' && /^[a-zA-Z0-9_][\w./:+-]{0,199}$/.test(id)
if (!/^[1-9]\d{0,4}$/.test(port) || Number(port)>65535 || (check ? args.length>1 :
    command!=='run' || args.length<3 || args.length>4 || !validModel(model) || !/^[0-3]$/.test(k) || !['raw','M','G','E','GE','GEN'].includes(arm))) {
  console.error('Usage: local.mjs check [port] | run MODEL 0..3 raw|M|G|E|GE|GEN [port]')
  process.exit(2)
}

async function local(path, options, timeout=5000) {
  const response = await fetch(`http://127.0.0.1:${port}/v1/${path}`, {
    ...options, redirect:'error', signal:AbortSignal.timeout(timeout)
  })
  if (!response.ok) throw new Error(`http-${response.status}`)
  return response.json()
}

async function probe(row) {
  const listing = await local('models')
  const models = listing.data.map(entry=>entry.id).filter(validModel)
  if (check) return {port:Number(port),models}
  if (!models.includes(model)) throw new Error('model-unavailable')
  const fixtures = execFileSync(process.execPath,[fileURLToPath(new URL('m011.mjs',import.meta.url))],{
    cwd:fileURLToPath(new URL('../../../',import.meta.url)), encoding:'utf8', stdio:['ignore','pipe','pipe']
  })
  const {messages,expected} = fixtures.trim().split(/\r?\n/).map(JSON.parse).find(f=>f.k===row.k && f.arm===arm)
  const properties = {timezone:{type:'string'},schema_change:{type:'boolean'},audit_id:{type:'string'}}
  const tool = {type:'function',function:{name:'record_zone',parameters:{type:'object',properties,required:Object.keys(properties)}}}
  const body = JSON.stringify({model,messages,tools:[tool],temperature:0,max_tokens:2048,stream:false})
  row.inputHash = createHash('sha256').update(body).digest('hex')
  row.visible = JSON.stringify(messages).includes(expected.audit_id)
  row.bytes = Buffer.byteLength(body)
  const start = performance.now()
  const response = await local('chat/completions',{method:'POST',body,headers:{'Content-Type':'application/json','x-omniroute-no-memory':'true'}},120000)
  row.ms = Math.round(performance.now()-start)
  if (response.model !== model) throw new Error('model-mismatch')
  const {prompt_tokens:inp,completion_tokens:gen} = response.usage ?? {}
  if (!Number.isSafeInteger(inp) || inp<=0 || !Number.isSafeInteger(gen) || gen<0) throw new Error('missing-usage')
  if (response.choices?.length!==1 || !response.choices[0].message) throw new Error('bad-response')
  const calls = response.choices[0].message.tool_calls ?? []
  if (!Array.isArray(calls)) throw new Error('bad-response')
  const fn = calls[0]?.function
  let values
  try { values = JSON.parse(fn?.arguments) } catch { /* invalid or missing call is a failed completion */ }
  const single = calls.length===1 && calls[0]?.type==='function' && fn?.name==='record_zone'
  const pass = Boolean(single && values && Object.keys(values).length===3 && Object.keys(expected).every(key=>values[key]===expected[key]))
  const outcome = pass ? 'exact' : !single ? 'invalid-call' : values?.audit_id==='UNKNOWN' ? 'abstained-id' : 'incorrect'
  return {status:'measured',inp,gen,calls:calls.length,pass,outcome}
}

const row = check ? {} : {runId:randomUUID(),at:new Date().toISOString(),track:'local-m011',model,k:Number(k),arm}
try {
  Object.assign(row,await probe(row))
} catch (error) {
  const reason = /^(http-\d{3}|model-unavailable|model-mismatch|missing-usage|bad-response)$/.test(error.message)
    ? error.message : error.name==='TimeoutError' ? 'timeout' : 'probe-error'
  Object.assign(row,{status:'blocked',reason})
  process.exitCode = 1
}
if (!check) {
  mkdirSync('bench/out',{recursive:true})
  appendFileSync('bench/out/local-m011.jsonl',JSON.stringify(row)+'\n',{mode:0o600})
}
console.log(JSON.stringify(row))
