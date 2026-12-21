import {pathToFileURL} from 'node:url'
import {HYPOTHESES, buildResearchMatrix, validateResearchMatrix} from './campaign-matrix.mjs'
import {validateDriverRegistry} from './driver-registry.mjs'

// Plan the matching native controls. Do not substitute direct model requests for agent sessions.
export function buildNativeSpec({hypothesis, caseId, arm='native', budget, replicate=0, endpoint}) {
  if (endpoint !== undefined) throw new Error('No verified native endpoint')
  if (!Object.hasOwn(HYPOTHESES, hypothesis) || !HYPOTHESES[hypothesis].cases.includes(caseId) || arm !== 'native') {
    throw new RangeError('Unknown native case')
  }
  if (![budget?.tokens, budget?.ms].every(n => Number.isSafeInteger(n) && n > 0) ||
      !Number.isSafeInteger(replicate) || replicate < 0) throw new RangeError('Invalid budget or replicate')
  return {hypothesis, caseId, arm, replicate, budget, status:'BLOCKED', reason:'Native OpenCode execution not verified'}
}

export function prepareNativeMatrix(replicates=1) {
  const matrix = buildResearchMatrix({model:'offline-plan', replicates})
  validateResearchMatrix(matrix)
  const unique = new Map()
  for (const {h, caseId, replicate} of matrix.cells) {
    const key = `${h}:${caseId}:${replicate}`
    if (!unique.has(key)) unique.set(key, buildNativeSpec({hypothesis:h, caseId, replicate, budget:matrix.budget}))
  }
  return [...unique.values()]
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const registry = await validateDriverRegistry()
  if (!registry.valid) throw new Error(registry.errors.join(', '))
  const controls = prepareNativeMatrix()
  console.log(JSON.stringify({mode:'offline-plan', hypotheses:Object.keys(HYPOTHESES).length, controls, executed:0}))
}
