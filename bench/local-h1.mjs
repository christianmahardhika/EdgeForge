import {appendFileSync, mkdirSync} from 'node:fs'
import {randomUUID, createHash} from 'node:crypto'

export const H1_ARMS = Object.freeze(['raw','masking','selected-evidence'])
export function gradeH1({returns, artifact, visibleIds} = {}) {
  const current = 'AUD-4831'
  return {firstReturn:Array.isArray(returns)&&returns.length ? returns[0]===current : null, artifactPass:artifact?.auditId===current&&artifact?.exportTime==='UTC'&&artifact?.uiTime==='local'&&artifact?.schemaChanged===false&&artifact?.nextAction==='test UTC export', visibility:Array.isArray(visibleIds)?visibleIds.includes(current):null}
}
export function sanitizeH1(row) { const {prompt, expected, output, ...safe}=row; return safe }
export function recordH1(row, file='bench/out/local-h1-s2.jsonl') { mkdirSync('bench/out',{recursive:true}); appendFileSync(file,JSON.stringify(sanitizeH1({...row,runId:row.runId??randomUUID(),inputHash:createHash('sha256').update(JSON.stringify(row.input??'')).digest('hex')}))+'\n'); }
