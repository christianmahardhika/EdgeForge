// Explicit boundary cues; pure classifier, never mutates graph state.
const textOf = value => typeof value === 'string' ? value.toLowerCase() : ''
export function classifyBoundary(text, active, graph = {paths: []}) {
  if (typeof active !== 'string' || !active) return {kind: 'abstain', suggestion: null, reason: 'bad-active'}
  const value = textOf(text)
  const exact = graph.paths.find(path => path.id === active)
  if (/\b(return|go back|switch back)\b/.test(value)) return {kind: 'return', suggestion: exact ? active : null, reason: exact ? null : 'unknown-active'}
  if (/\b(continue|keep going|resume)\b/.test(value)) return {kind: 'continue', suggestion: active, reason: null}
  const child = graph.paths.find(path => path.parent === active && path.title && value.includes(path.title.toLowerCase()))
  if (child) return {kind: 'dependent', suggestion: child.id, reason: null}
  const independent = graph.paths.filter(path => path.parent === null && path.id !== active && path.title && value.includes(path.title.toLowerCase()))
  if (independent.length === 1) return {kind: 'independent', suggestion: independent[0].id, reason: null}
  if (independent.length > 1) return {kind: 'abstain', suggestion: null, reason: 'ambiguous-title'}
  return {kind: 'abstain', suggestion: null, reason: 'no-explicit-cue'}
}
