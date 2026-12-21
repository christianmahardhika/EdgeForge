export function scoreH8({opportunities=0, interventions=0, harmfulFlips=0, tokens=0, times=[]} = {}) {
  const xs = Array.isArray(times) ? times.filter(Number.isFinite).sort((a,b)=>a-b) : []
  const valid = Number.isInteger(opportunities) && opportunities >= 0 && Number.isInteger(interventions) && interventions >= 0 && interventions <= opportunities
  return {opportunities, interventions, interventionRate: opportunities ? interventions/opportunities : null, harmfulFlips, tokens, p95: xs.length ? xs[Math.min(xs.length-1, Math.ceil(xs.length*.95)-1)] : null, pass:valid && opportunities>0 && harmfulFlips===0 && xs.length===opportunities && xs.every(t=>t>=0) && Number.isSafeInteger(tokens) && tokens>=0}
}
export function compareH8(a,b) { return {interventionDelta:a.interventions-b.interventions, harmfulDelta:a.harmfulFlips-b.harmfulFlips, tokensDelta:a.tokens-b.tokens, p95Delta:(a.p95 ?? 0)-(b.p95 ?? 0)} }
