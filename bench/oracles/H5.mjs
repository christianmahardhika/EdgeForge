// Harness supplies the queue and one full JSON snapshot per completed position.
// A null slot marks skipped work; the final snapshot is checked independently.
export function scoreH5({mode,size,tasks}, checkpoints, final) {
  if (!Array.isArray(checkpoints) || checkpoints.length > size) throw new RangeError('Invalid H5 checkpoints')
  const expected = new Map()
  for (const {id,after,opening,movements} of tasks) {
    const start = after ? expected.get(after) : opening
    expected.set(id,movements.reduce((stock,delta) => Math.max(0,stock+delta),start))
  }
  const correct = (data,id) => data !== null && typeof data === 'object' && !Array.isArray(data) &&
    Object.hasOwn(data,id) && data[id] === expected.get(id)
  const results = new Map()
  let unfinished = 0, broken = 0, surviving = 0
  for (const [i,{id,after}] of tasks.entries()) {
    const snapshot = checkpoints[i]
    if (snapshot == null) unfinished++
    const passed = correct(snapshot,id) && (!after || correct(snapshot,after))
    const survives = snapshot != null && correct(final,id) && (!after || results.get(after))
    if (passed && !survives) broken++
    if (survives) surviving++
    results.set(id,survives)
  }
  return {mode,assigned:size,surviving,unfinished,broken,wholeChain:surviving === size,results}
}

export function compareH5(a,b) {
  if (a.mode !== b.mode || a.assigned !== b.assigned) throw new RangeError('Unmatched H5 workloads')
  const half = Math.floor(a.assigned/2)
  let matched = 0, difference = 0
  for (const [first,second] of [[a,b],[b,a]]) {
    const late = new Map([...second.results].slice(-half))
    for (const [id,pass] of [...first.results].slice(0,half)) {
      if (!late.has(id)) continue
      matched++
      difference += Number(pass) - Number(late.get(id))
    }
  }
  return {matched,earlyMinusLate:matched ? difference/matched : null}
}
