import {createHash} from 'node:crypto'

const clone = value => structuredClone(value)
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')

export function branch(graph, id, {parent = graph.active, title = id} = {}) {
  if (!graph?.paths || graph.paths.some(path => path.id === id)) return {graph, reason: 'duplicate-path'}
  if (!graph.paths.some(path => path.id === parent)) return {graph, reason: 'missing-parent'}
  const next = clone(graph)
  next.paths.push({id, title, parent, depends: [], state: 'preserved', lastTurn: 0, messageIds: [], waypoint: id})
  return {graph: next, reason: null}
}

export function createIndependent(graph, id, title = id) {
  if (!graph?.paths || graph.paths.some(path => path.id === id)) return {graph, reason: 'duplicate-path'}
  const next = clone(graph)
  next.paths.push({id, title, parent: null, depends: [], state: 'preserved', lastTurn: 0, messageIds: [], waypoint: id})
  return {graph: next, reason: null}
}

export function switchPath(graph, id, {pendingToolGroup = false} = {}) {
  if (pendingToolGroup) return {graph, reason: 'pending-tool-group'}
  const target = graph?.paths?.find(path => path.id === id)
  if (!target) return {graph, reason: 'unknown-path'}
  const next = clone(graph)
  for (const path of next.paths) path.state = path.id === id ? 'full' : (path.state === 'evicted' ? 'evicted' : 'preserved')
  next.active = id
  return {graph: next, reason: null}
}

export function checkpoint(graph, id = graph?.active) {
  if (!graph?.paths?.some(path => path.id === id)) return {graph, reason: 'unknown-path'}
  return {graph: clone(graph), reason: null, revisionDigest: digest(graph)}
}

export function loadTail(messages, ids, limit = 3) {
  const selected = messages.filter(message => ids.includes(message.id))
  if (selected.length > limit) return {messages: selected.slice(-limit), partial: true, reason: 'tail-bounded'}
  return {messages: selected, partial: false, reason: null}
}

export function searchTitles(graph, query) {
  const q = String(query ?? '').toLowerCase()
  return (graph?.paths ?? []).filter(path => path.title.toLowerCase().includes(q)).map(path => ({id: path.id, title: path.title}))
}
