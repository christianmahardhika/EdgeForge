export function scoreH10({rescues=0, nativeFailures=0, harms=0, nativeSuccesses=0} = {}) {
  const pairs = nativeFailures + nativeSuccesses
  return {rescues, nativeFailures, harms, nativeSuccesses, net: rescues-harms, rate: pairs ? (rescues-harms)/pairs : null}
}
export function compareH10(a,b) { return {rescuesDelta:a.rescues-b.rescues, harmsDelta:a.harms-b.harms, rateDelta:a.rate == null || b.rate == null ? null : a.rate-b.rate} }
