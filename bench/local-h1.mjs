import {appendFileSync, mkdirSync} from 'node:fs'
import {randomUUID, createHash} from 'node:crypto'

export const H1_ARMS = Object.freeze(['raw','masking','selected-evidence'])
export function gradeH1({returns, artifact, visibleIds} = {}) {
  const current = 'AUD-4831'
  return {firstReturn:Array.isArray(returns)&&returns.length ? returns[0]===current : null, artifactPass:artifact?.auditId===current&&artifact?.exportTime==='UTC'&&artifact?.uiTime==='local'&&artifact?.schemaChanged===false&&artifact?.nextAction==='test UTC export', visibility:Array.isArray(visibleIds)?visibleIds.includes(current):null}
}
export function sanitizeH1(row) { const {prompt, expected, output, ...safe}=row; return safe }
export function buildH1Request(model, arm, messages) {
  if (!/^[\w./:+-]+$/.test(model) || !H1_ARMS.includes(arm) || !Array.isArray(messages)) throw new RangeError('invalid H1 request')
  const q = structuredClone(messages)
  if (arm === 'masking') for (const message of q.filter(x => x.role === 'tool').slice(0, -2)) message.content = '[omitted]'
  if (arm === 'selected-evidence') {
    for (const message of q.filter(x => x.role === 'tool').slice(0, -2)) message.content = '[omitted]'
    q.push({role:'system',content:'Retain the current export audit evidence and return the requested artifact.'})
  }
  return {model,messages:q,temperature:0,max_tokens:2048,stream:false}
}
export function recordH1(row, file='bench/out/local-h1-s2.jsonl') { mkdirSync('bench/out',{recursive:true}); appendFileSync(file,JSON.stringify(sanitizeH1({...row,runId:row.runId??randomUUID(),inputHash:createHash('sha256').update(JSON.stringify(row.input??'')).digest('hex')}))+'\n'); }
