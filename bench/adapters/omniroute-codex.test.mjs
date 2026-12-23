import test from 'node:test'
import assert from 'node:assert/strict'
import {CODEX_MODEL,runCodex} from './omniroute-codex.mjs'

const good={model:'gpt-6-luna',usage:{prompt_tokens:2,completion_tokens:3},choices:[{message:{content:'{}'},finish_reason:'stop'}]}
async function withFetch(value, fn) { const old=globalThis.fetch; globalThis.fetch=async (_url, options)=>{assert.equal(options.redirect,'error');return value}; try{return await fn()} finally{globalThis.fetch=old} }
function response(body, status=200){return {ok:status>=200&&status<300,status,json:async()=>body}}

test('accepts only declared normalized alias and preserves requested identity',async()=>{
 const row=await withFetch(response(good),()=>runCodex({prompt:'x',apiKey:undefined}))
 assert.equal(row.requestedModel,CODEX_MODEL); assert.equal(row.returnedModel,'gpt-6-luna')
})
test('rejects mismatched model',async()=>{await assert.rejects(withFetch(response({...good,model:'gpt-6-luna-high'}),()=>runCodex({prompt:'x'})),/model-mismatch/)})
test('rejects redirect response before parsing as success',async()=>{await assert.rejects(withFetch(response({},302),()=>runCodex({prompt:'x'})),/http-302/)})
test('rejects missing usage',async()=>{await assert.rejects(withFetch(response({...good,usage:{prompt_tokens:2}}),()=>runCodex({prompt:'x'})),/missing-usage/)})
test('does not log or return authorization',async()=>{const row=await withFetch(response(good),()=>runCodex({prompt:'x',apiKey:'secret-not-output'})); assert.equal(JSON.stringify(row).includes('secret-not-output'),false)})
