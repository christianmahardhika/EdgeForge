export function scoreH9({assigned=0, surviving=0, broken=0, unnecessaryRechecks=0} = {}) {
  const valid = Number.isInteger(assigned) && assigned >= 0 && Number.isInteger(surviving) && surviving >= 0 && surviving <= assigned
  return {assigned, surviving, broken, unnecessaryRechecks, survivalRate: assigned ? surviving/assigned : null, pass: valid && assigned > 0 && surviving === assigned && broken === 0 && Number.isSafeInteger(unnecessaryRechecks) && unnecessaryRechecks >= 0}
}
export function compareH9(a,b) { return {survivingDelta:a.surviving-b.surviving, brokenDelta:a.broken-b.broken, rerunDelta:a.unnecessaryRechecks-b.unnecessaryRechecks} }
