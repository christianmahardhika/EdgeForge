import {queueH5} from './H5.mjs'
const modes=new Set(['isolated','interleaved','dependent']); const statuses=new Set(['pass','fail','unfinished'])
const validId=x=>typeof x==='string' && /^stock-(?:[1-9]|1[0-9]|20)$/.test(x)
export function createH5Runner(){const states=new WeakMap(); return {
 start(mode,size,rotation=0){if(!modes.has(mode)||![5,20].includes(size)||![0,1].includes(rotation))throw new RangeError('unsupported H5 queue'); const state={queue:queueH5(mode,size,rotation),events:[]};states.set(state,state);return state},
 resume(result,event){const s=states.get(result);if(!s||!event||typeof event!=='object'||!validId(event.taskId)||!statuses.has(event.status))throw new TypeError('invalid resume event');const e={type:'resume',taskId:event.taskId,status:event.status};s.events.push(e);return {...e}},
 complete(result,taskId,closing){const s=states.get(result);if(!s||!validId(taskId)||!Number.isSafeInteger(closing)||closing<0)throw new TypeError('invalid completion');const e={type:'task-complete',taskId,closing};s.events.push(e);return {...e}},
 events(result){const s=states.get(result);if(!s)throw new TypeError('invalid runner result');return s.events.map(e=>({...e}))}
}}
