import {runH7} from './adapters/qwen-local.mjs'
import {runH6} from './run-h6-local.mjs'
import {buildH1LiveRequest} from './adapters/h1-local.mjs'
const live={H1:async cell=>({status:'ready',request:buildH1LiveRequest(cell.position??'early',cell.arm)}),H6:runH6,H7:runH7}
const prerequisites=Object.freeze({H1:'S2 local adapter not implemented',H2:'paired checkpoint driver',H3:'native revision driver',H4:'executed patch grader',H5:'resume-capable queue driver',H8:'timing arms',H9:'native rerun driver',H10:'held-out challenger families'})
export function dispatchPlan(h){if(live[h])return {kind:'live',run:live[h]};return {kind:'terminal',status:'BLOCKED',reason:prerequisites[h]??'unknown hypothesis'}}
export async function dispatchCell(cell) {
  const plan = dispatchPlan(cell.h)
  if (plan.kind === 'terminal') return {status:plan.status,h:cell.h,caseId:cell.caseId,arm:cell.arm,reason:plan.reason}
  if (cell.h === 'H1') {
    if (cell.caseId !== 'S2') throw new Error('invalid S2 case')
    return plan.run(cell)
  }
  const variant = /^S11-([abc])$/.exec(cell.caseId)?.[1]
  if (!variant || (cell.variant !== undefined && cell.variant !== variant)) throw new Error('invalid S11 case')
  return plan.run({variant,arm:cell.arm})
}
