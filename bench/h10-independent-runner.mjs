import {readFileSync,existsSync} from 'node:fs'
import {gradePlanning} from './oracles/H10-planning.mjs'
import {gradeExecution} from './oracles/H10-execution.mjs'

const allowed=new Set(['HP1','HP2','HP3','HE1','HE2','HE3'])
export function gradeSubmission({taskId,track,arm,submission}) {
  if(!allowed.has(taskId)||!['native','challenger'].includes(arm)) throw new Error('invalid heldout submission')
  if(track==='planning'&&!taskId.startsWith('HP')) throw new Error('track/task mismatch')
  if(track==='execution'&&!taskId.startsWith('HE')) throw new Error('track/task mismatch')
  const result=track==='planning'?gradePlanning(taskId,submission):gradeExecution(taskId,submission)
  return {...result,arm,track}
}
export function loadSubmission(path) {
  if(!existsSync(path)) throw new Error(`missing heldout submission: ${path}`)
  const x=JSON.parse(readFileSync(path,'utf8'))
  return gradeSubmission(x)
}
