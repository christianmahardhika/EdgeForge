import {validateDriverRegistry} from './driver-registry.mjs'
import {buildResearchMatrix,validateResearchMatrix} from './campaign-matrix.mjs'
import {buildManifest} from './run-campaign.mjs'

// An offline self-check cannot provide owner approval for its own digest.
export async function auditLaunch({model='openrouter/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free'}={}) {
  const registry = await validateDriverRegistry()
  const matrix = buildResearchMatrix({model})
  validateResearchMatrix(matrix)
  const manifest = buildManifest({cells:matrix.cells, model, budget:matrix.budget})
  return {ready:false, integrity:registry.valid, registry, matrixCells:matrix.cells.length,
    manifestDigest:manifest.digest, reason:registry.valid ? 'runner integrity only; live approval and cell drivers still required' : 'invalid registry'}
}
