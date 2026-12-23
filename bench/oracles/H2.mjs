import { oracleS11 } from './S11.mjs'

// Grade against the original replay, never against the checkpoint or a claimed revision.
export function oracleH2(artifact, variant) {
  if (variant !== 'a' && variant !== 'b') return { pass: false, reasons: ['unknown H2 variant'] }
  return oracleS11(artifact, variant)
}
