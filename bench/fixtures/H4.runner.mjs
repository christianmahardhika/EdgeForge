const variants = new Set(['a','b'])
export function createH4Runner() {
  const states = new WeakMap()
  return {
    start(variant) { if (!variants.has(variant)) throw new RangeError('unknown S11 variant'); const state={events:[]}; states.set(state,state); return state },
    review(result, policy) { const state=states.get(result); if (!state) throw new TypeError('invalid runner result'); if (!['silence','always','triggered'].includes(policy)) throw new RangeError('unknown review policy'); if (policy==='silence') return null; const prompt=policy==='triggered'?'counterexample':'counterexample'; const event={type:'review',policy,prompt}; state.events.push(event); return prompt },
    recordBehavior(result, value) { const state=states.get(result); if (!state || !value || typeof value !== 'object' || Object.keys(value).some(k=>!['passed','cases'].includes(k)) || typeof value.passed !== 'boolean' || !Number.isSafeInteger(value.cases) || value.cases<0) throw new TypeError('invalid behavior result'); const event={type:'behavior-result',passed:value.passed,cases:value.cases}; state.events.push(event); return {...event} },
    events(result) { const state=states.get(result); if (!state) throw new TypeError('invalid runner result'); return state.events.map(e=>({...e})) }
  }
}
