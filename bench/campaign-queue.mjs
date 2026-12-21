import {buildResearchMatrix} from './campaign-matrix.mjs'
import {driverDefinitions} from './driver-registry.mjs'

export function buildQueue(options={}) {
  const matrix=buildResearchMatrix({model:'openrouter/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',replicates:1,budget:{tokens:2048,ms:120000},...options})
  return matrix.cells.map((cell,index)=>({queueId:`Q${String(index+1).padStart(2,'0')}`,...cell,driver:driverDefinitions()[cell.h]?.module??null,status:'pending',attempts:0}))
}
export function nextReady(queue) { return queue.find(item=>item.status==='pending')??null }
export function transition(queue,queueId,status,evidence={}) {
  if(!['measured','inconclusive','blocked','rejected','supported'].includes(status)) throw new RangeError('invalid terminal status')
  const item=queue.find(x=>x.queueId===queueId); if(!item) throw new RangeError('unknown queue item')
  if(item.status!=='pending') throw new Error('queue item already terminal')
  Object.assign(item,{status,attempts:item.attempts+1,evidence}); return item
}
export function queueSummary(queue) { return Object.fromEntries(['pending','measured','inconclusive','blocked','rejected','supported'].map(status=>[status,queue.filter(x=>x.status===status).length])) }
