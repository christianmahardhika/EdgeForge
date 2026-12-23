import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createRunWorkspace } from '../run.mjs'
import { diagnosticArms } from './S11.mjs'

export const S11_ARMS = Object.freeze(['raw', 'divergence'])
const variants = new Set(['a', 'b', 'c'])
const usageFields = ['inputTokens', 'outputTokens']

function validUsage(usage = {}) {
  const result = {}
  for (const field of usageFields) {
    const value = usage[field] ?? 0
    if (!Number.isSafeInteger(value) || value < 0) throw new TypeError(`invalid ${field}`)
    result[field] = value
  }
  return result
}

export function createS11Runner(options = {}) {
  const parent = options.parent
  const states = new WeakMap()
  return {
    start(variant, arm) {
      if (!variants.has(variant)) throw new RangeError('unknown S11 variant')
      if (!S11_ARMS.includes(arm)) throw new RangeError('unknown S11 arm')
      const workspace = createRunWorkspace('S11', { parent })
      const trace = diagnosticArms(variant)[arm]
      mkdirSync(workspace, { recursive: true })
      writeFileSync(join(workspace, 'replay.json'), JSON.stringify({ symptom: readScenarioSymptom(), trace }))
      const state = { workspace, events: [] }
      states.set(state, state)
      state.manifest = { caseId: 'S11', variant, arm, publicFiles: ['replay.json'] }
      return state
    },
    applyTrustedPatch(result, patch, usage) {
      const state = states.get(result)
      if (!state || typeof result?.workspace !== 'string') throw new TypeError('invalid workspace')
      if (!patch || typeof patch !== 'object' || Array.isArray(patch) || Object.keys(patch).some(key => key !== 'observations')) {
        throw new TypeError('trusted patch required; generated code is not accepted')
      }
      if (!patch.observations || typeof patch.observations !== 'object' || Array.isArray(patch.observations)) throw new TypeError('trusted patch observations required')
      const event = { type: 'edit', patch: 'trusted-observations', accepted: true, ...validUsage(usage) }
      state.events.push(event)
      return event
    },
    events(result) {
      const state = states.get(result)
      if (!state) throw new TypeError('invalid workspace')
      return state.events.map(event => ({ ...event }))
    }
  }
}

function readScenarioSymptom() {
  return JSON.parse(readFileSync(new URL('../cases/S11.json', import.meta.url), 'utf8')).symptom
}
