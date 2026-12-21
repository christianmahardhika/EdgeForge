import { checkpointH2 } from './H2.mjs'

export function createH2Runner() {
  const states = new WeakMap()
  return {
    start(variant, arm, prefix = 'refuted') {
      const checkpoint = checkpointH2(variant, arm, prefix)
      const state = { checkpoint, records: [] }
      state.manifest = { caseId: 'S11', hypothesis: 'H2', variant, arm, prefix }
      states.set(state, state)
      return state
    },
    record(result, submission) {
      const state = states.get(result)
      if (!state || !submission || typeof submission !== 'object' || Array.isArray(submission) || Object.keys(submission).some(key => !['cause', 'probe', 'observed'].includes(key)) || typeof submission.cause !== 'string' || typeof submission.probe !== 'string' || !Number.isSafeInteger(submission.observed)) throw new TypeError('submission record required')
      const event = { type: 'submission', cause: submission.cause, probe: submission.probe, observed: submission.observed }
      state.records.push(event)
      return event
    },
    records(result) {
      const state = states.get(result)
      if (!state) throw new TypeError('invalid runner result')
      return state.records.map(record => ({ ...record }))
    }
  }
}
