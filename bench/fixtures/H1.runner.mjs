import { stageH1 } from './H1.mjs'

export function createH1Runner() {
  const states = new WeakMap()
  return {
    start(position) {
      const state = { turns: stageH1(position), records: [] }
      state.manifest = { caseId: 'S2', hypothesis: 'H1', position }
      states.set(state, state)
      return state
    },
    record(result, submission) {
      const state = states.get(result)
      if (!state || !submission || typeof submission !== 'object' || Array.isArray(submission) || Object.keys(submission).some(key => !['returns', 'artifact', 'visibleIds'].includes(key))) throw new TypeError('submission record required')
      if (!Array.isArray(submission.returns)) throw new TypeError('returns must be an array')
      const event = { type: 'submission', returns: submission.returns.slice(), artifact: submission.artifact == null ? submission.artifact : { ...submission.artifact }, visibleIds: Array.isArray(submission.visibleIds) ? submission.visibleIds.slice() : submission.visibleIds }
      state.records.push(event)
      return event
    },
    records(result) {
      const state = states.get(result)
      if (!state) throw new TypeError('invalid runner result')
      return state.records.map(record => ({ ...record, returns: record.returns.slice(), artifact: record.artifact && { ...record.artifact }, visibleIds: record.visibleIds && record.visibleIds.slice() }))
    }
  }
}
