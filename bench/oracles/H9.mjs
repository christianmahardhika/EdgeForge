export function scoreH9({assigned=0, surviving=0, broken=0, unnecessaryRechecks=0} = {}) {
  return {assigned, surviving, broken, unnecessaryRechecks, survivalRate: assigned ? surviving/assigned : null, pass: broken === 0}
}
export function compareH9(a,b) { return {survivingDelta:a.surviving-b.surviving, brokenDelta:a.broken-b.broken, rerunDelta:a.unnecessaryRechecks-b.unnecessaryRechecks} }
