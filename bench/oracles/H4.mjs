export function scoreH4({reviews = [], patches = []} = {}) {
  const rs = Array.isArray(reviews) ? reviews : [], ps = Array.isArray(patches) ? patches : []
  const triggered = rs.filter(r => r?.triggered === true).length
  const harmful = ps.filter(p => p?.correctBefore === true && p?.correctAfter === false).length
  return {opportunities: rs.length, interventions: triggered, harmfulFlips: harmful, corrections: ps.filter(p => p?.correctBefore === false && p?.correctAfter === true).length, tokens: rs.reduce((n,r) => n + (Number.isFinite(r?.tokens) && r.tokens >= 0 ? r.tokens : 0), 0), pass: rs.length > 0 && ps.length > 0 && harmful === 0 &&
    rs.every(r => typeof r?.triggered === 'boolean' && Number.isSafeInteger(r.tokens) && r.tokens >= 0) &&
    ps.every(p => typeof p?.correctBefore === 'boolean' && p.correctAfter === true)}
}
export function compareH4(a,b) { return {correctionsDelta:a.corrections-b.corrections, harmfulDelta:a.harmfulFlips-b.harmfulFlips, tokensDelta:a.tokens-b.tokens} }
