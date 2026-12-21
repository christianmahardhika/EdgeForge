import {createRunWorkspace} from '../run.mjs'

const variants = new Set(['dependency','unrelated','unknown'])
const scopes = new Set(['targeted','full'])
export function createH3Runner(options = {}) {
  const states = new WeakMap()
  return {
    start(variant) {
      if (!variants.has(variant)) throw new RangeError('unknown S12 variant')
      const state = {workspace:createRunWorkspace('H3', {parent:options.parent}), events:[]}
      states.set(state, state); return state
    },
    recheck(result, input = {}) {
      const state = states.get(result)
      if (!state || !scopes.has(input.scope) || !['known','unknown'].includes(input.ownership) || !Array.isArray(input.files) || input.files.some(file => typeof file !== 'string' || file.includes('..') || file.includes('/') && file.startsWith('/'))) throw new TypeError('invalid recheck')
      if (input.ownership === 'unknown' && input.scope !== 'full') throw new Error('unknown ownership requires full recheck')
      const event = {type:'recheck', scope:input.scope, files:[...input.files], ownership:input.ownership}
      state.events.push(event); return {...event}
    },
    events(result) { const state=states.get(result); if (!state) throw new TypeError('invalid runner result'); return state.events.map(e=>({...e,files:[...e.files]})) }
  }
}
