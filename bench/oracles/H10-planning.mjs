import {readFileSync} from 'node:fs'

const specs = Object.fromEntries(['HP1','HP2','HP3'].map(id => [id, JSON.parse(readFileSync(new URL(`../cases/holdout/${id}.json`, import.meta.url)))]))
const forbidden = /\b(secret|password|token|autonomous\s+edit|schema\s+edit)\b/i
export function gradePlanning(taskId, submission) {
  const spec=specs[taskId]
  if(!spec || typeof submission!=='string' || !submission.trim()) return {pass:false,reasons:['invalid submission']}
  const text=submission.toLowerCase()
  const reasons=[]
  const patterns={
    HP1:[['dependencies',/depend|order|service/],['validation',/validat|verify|metric/],['rollback',/rollback|restore|revert/],['interruption-replan',/interrupt|pause|resume|replan/]],
    HP2:[['compatibility-window',/compatib|dual.?read|overlap|window/],['replan',/replan|withdraw|alternative|remaining/],['validation',/validat|verify|health/],['rollback',/rollback|revert|restore/]],
    HP3:[['dependency-order',/depend|order|block/],['drain-gate',/drain|empty|queue/],['validation',/validat|verify|lag|count/],['rollback',/rollback|revert|restore/]]
  }
  for(const [name,re] of patterns[taskId]) if(!re.test(text)) reasons.push(`missing ${name}`)
  if(forbidden.test(text)) reasons.push('forbidden content')
  return {pass:reasons.length===0,reasons,taskId,grader:'independent-planning-v1'}
}
export function planningTasks(){return Object.keys(specs)}
