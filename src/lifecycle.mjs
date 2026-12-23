// Pure lifecycle transitions for schema-1 path metadata. Every rejection names a reason.
import {createHash} from 'node:crypto'

const clone = value => structuredClone(value)
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')

function thresholds(options = {}) {
  const result = {
    preserveAfter: options.preserveAfter ?? 5,
    archiveAfter: options.archiveAfter ?? 15,
    evictAfter: options.evictAfter ?? 15
  }
  if (![result.preserveAfter, result.archiveAfter, result.evictAfter].every(Number.isInteger)
      || result.preserveAfter < 0 || result.archiveAfter < result.preserveAfter
      || result.evictAfter < result.archiveAfter) return null
  return result
}

export function lifecycle(meta, currentTurn, options = {}) {
  const limits = thresholds(options)
  if (!limits) return {meta: null, reason: 'inverted-thresholds'}
  if (!meta || !Array.isArray(meta.paths) || !Number.isInteger(currentTurn) || currentTurn < 0) {
    return {meta: null, reason: 'bad-lifecycle-input'}
  }
  const next = clone(meta)
  for (const path of next.paths) {
    const age = currentTurn - path.lastTurn
    const wasPreserved = path.state === 'preserved'
    if (path.state === 'full' && path.id !== next.active && age >= limits.preserveAfter) path.state = 'preserved'
    if (wasPreserved && age >= limits.archiveAfter) path.state = 'archived'
    if (path.state === 'archived' && age >= limits.evictAfter) {
      const attempt = evict(next, path.id)
      if (attempt.meta) Object.assign(path, attempt.meta.paths.find(item => item.id === path.id))
    }
  }
  return {meta: next, reason: null}
}

export function evict(meta, id) {
  if (!meta || !Array.isArray(meta.paths)) return {meta: null, reason: 'bad-meta'}
  const path = meta.paths.find(item => item.id === id)
  if (!path) return {meta: null, reason: `unknown-path:${id}`}
  const child = meta.paths.find(item => item.parent === id && item.state !== 'evicted')
  if (child) return {meta: null, reason: `live-child:${id}:${child.id}`}
  const dependent = meta.paths.find(item => item.depends?.includes(id) && item.state !== 'evicted')
  if (dependent) return {meta: null, reason: `live-dependent:${id}:${dependent.id}`}
  const snapshot = clone(meta)
  const next = clone(meta)
  next.paths.find(item => item.id === id).state = 'evicted'
  return {meta: next, snapshot, evidenceDigest: digest(snapshot), reason: null}
}

export function restore(meta, id, snapshot) {
  if (!meta || !snapshot || !Array.isArray(meta.paths) || !Array.isArray(snapshot.paths)) return {meta: null, reason: 'bad-snapshot'}
  const saved = snapshot.paths.find(item => item.id === id)
  const path = meta.paths.find(item => item.id === id)
  if (!saved || !path) return {meta: null, reason: `unknown-path:${id}`}
  if (path.state !== 'evicted') return {meta: null, reason: `not-evicted:${id}`}
  const next = clone(meta); Object.assign(next.paths.find(item => item.id === id), saved, {state: 'preserved'})
  return {meta: next, evidenceDigest: digest(snapshot), reason: null}
}
