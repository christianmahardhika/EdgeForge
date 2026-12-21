export function scoreH10({rescues=0, nativeFailures=0, harms=0, nativeSuccesses=0} = {}) {
  const pairs = nativeFailures + nativeSuccesses
  const counts = [rescues, nativeFailures, harms, nativeSuccesses]
  const valid = counts.every(n => Number.isInteger(n) && n >= 0) && rescues <= nativeFailures && harms <= nativeSuccesses
  return {rescues, nativeFailures, harms, nativeSuccesses, net: rescues-harms, rate: valid && pairs ? (rescues-harms)/pairs : null, valid}
}
export function compareH10(a,b) { return {rescuesDelta:a.rescues-b.rescues, harmsDelta:a.harms-b.harms, rateDelta:a.rate == null || b.rate == null ? null : a.rate-b.rate} }
