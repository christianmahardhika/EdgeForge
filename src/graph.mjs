// src/graph.mjs
// Schema-1 session graph metadata: parsing, validation and map rendering
// (design docs/design/cmp.md; unit cards E01-E08). Pure: zero I/O, zero
// mutation of inputs.
//
// Conventions (recorded decisions):
// - Canonical map order is the `paths` array order of the metadata, never a
//   re-sort (same convention as the binding map in src/project.mjs).
// - Unknown path states are REJECTED with a reason by validateGraph (R5:
//   never silently dropped).
// - The same message id twice inside one path is the same owner, not a
//   conflict; only cross-path ownership conflicts are rejected (E07).
// - "Archived title only" follows the src/project.mjs map-line convention:
//   `id title [archived]` — title plus state marker, no waypoint reference,
//   no message ids. Preserved lines carry the waypoint key because the
//   design maps preserved -> waypoint.

const STATES = new Set(['full', 'preserved', 'archived', 'evicted'])

const isPlainObject = value => typeof value === 'object' && value !== null && !Array.isArray(value)

// Extract the first fenced ```json block from a snapshot document. Returns
// the raw block text or null when no such block exists.
function extractBlock(text) {
  if (typeof text !== 'string') return null
  const match = text.match(/```json\s*\n([\s\S]*?)\n\s*```/)
  return match ? match[1] : null
}

// E01: parse the versioned metadata block and reject unknown schema.
// Returns {meta} on success, {meta: null, bypass: reason} otherwise. The
// reason always names the defect; nothing is silently dropped (R5).
export function parseMetadata(text) {
  const raw = extractBlock(text)
  if (raw === null) return {meta: null, bypass: 'no-metadata-block'}
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    return {meta: null, bypass: 'bad-json'}
  }
  if (!isPlainObject(parsed)) return {meta: null, bypass: 'not-object'}
  if (!('schema' in parsed)) return {meta: null, bypass: 'unknown-schema:missing'}
  if (parsed.schema !== 1) return {meta: null, bypass: `unknown-schema:${String(parsed.schema)}`}
  if (typeof parsed.session !== 'string' || !parsed.session) return {meta: null, bypass: 'bad-session'}
  if (!Number.isInteger(parsed.rev) || parsed.rev < 1) return {meta: null, bypass: 'bad-rev'}
  if (typeof parsed.active !== 'string' || !parsed.active) return {meta: null, bypass: 'bad-active-field'}
  if (!Array.isArray(parsed.paths)) return {meta: null, bypass: 'bad-paths'}
  for (const path of parsed.paths) {
    if (!isPlainObject(path)
        || typeof path.id !== 'string' || !path.id
        || typeof path.title !== 'string'
        || !(path.parent === null || typeof path.parent === 'string')
        || !Array.isArray(path.depends) || path.depends.some(dep => typeof dep !== 'string' || !dep)
        || typeof path.state !== 'string'
        || !Number.isInteger(path.lastTurn) || path.lastTurn < 0
        || !Array.isArray(path.messageIds) || path.messageIds.some(id => typeof id !== 'string' || !id)
        || typeof path.waypoint !== 'string') {
      return {meta: null, bypass: 'bad-path-shape'}
    }
  }
  return {meta: parsed, bypass: null}
}

// E02-E07 (+ unknown-state gate): validate a parsed schema-1 metadata
// object. Returns null when valid, otherwise a reason string. Iteration and
// cycle reporting follow the paths array order, so reasons are deterministic.
export function validateGraph(meta) {
  // E02: path ids are unique.
  const ids = new Set()
  for (const path of meta.paths) {
    if (ids.has(path.id)) return `duplicate-path:${path.id}`
    ids.add(path.id)
  }
  // R5 gate: an unknown state cannot be classified, so reject with a reason
  // instead of dropping the path.
  for (const path of meta.paths) {
    if (!STATES.has(path.state)) return `unknown-state:${path.id}`
  }
  // E03: every parent reference resolves to an existing path id.
  for (const path of meta.paths) {
    if (path.parent !== null && !ids.has(path.parent)) return `missing-parent:${path.id}:${path.parent}`
  }
  // E04: no parent cycles. Walk each ancestry chain; a node seen twice in
  // the current chain closes the cycle (reported from first occurrence).
  for (const path of meta.paths) {
    const chain = []
    let current = path
    while (current !== null && current !== undefined) {
      const index = chain.findIndex(other => other.id === current.id)
      if (index !== -1) return `parent-cycle:${chain.slice(index).map(node => node.id).join('->')}`
      chain.push(current)
      current = current.parent === null ? null : meta.paths.find(other => other.id === current.parent)
    }
  }
  // E05: dependencies resolve and form a DAG. A child may depend on its
  // parent; only missing references and cycles are rejected.
  for (const path of meta.paths) {
    for (const dep of path.depends) {
      if (!ids.has(dep)) return `missing-dependency:${path.id}:${dep}`
    }
  }
  for (const path of meta.paths) {
    const chain = []
    const walk = node => {
      chain.push(node)
      for (const dep of node.depends) {
        const index = chain.findIndex(other => other.id === dep)
        if (index !== -1) return chain.slice(index).map(other => other.id).join('->')
        const cycle = walk(meta.paths.find(other => other.id === dep))
        if (cycle) return cycle
      }
      chain.pop()
      return null
    }
    const cycle = walk(path)
    if (cycle) return `dependency-cycle:${cycle}`
  }
  // E06: exactly one full path, and the active pointer names it.
  const full = meta.paths.filter(path => path.state === 'full')
  if (full.length === 0) return 'no-full-path'
  if (full.length > 1) return `multiple-full-paths:${full.length}`
  if (!ids.has(meta.active)) return `unknown-active:${meta.active}`
  if (meta.active !== full[0].id) return `bad-active:${meta.active}`
  // E07: a message id is bound once. The same id inside one path is the
  // same owner (no conflict); two different paths claiming it is a conflict.
  const owner = new Map()
  for (const path of meta.paths) {
    for (const id of path.messageIds) {
      if (owner.has(id) && owner.get(id) !== path.id) return `ambiguous-message:${id}`
      owner.set(id, path.id)
    }
  }
  return null
}

// E08: render the compact map in stable (paths array) order:
// full -> active marker; preserved -> waypoint reference; archived -> title
// only; evicted -> absent. Unknown states throw (validation's job is to
// reject them before rendering, R5: never silently dropped).
export function renderMap(meta) {
  const lines = []
  for (const path of meta.paths) {
    if (path.state === 'evicted') continue
    if (path.state === 'full') lines.push(`${path.id} ${path.title} [active]`)
    else if (path.state === 'preserved') lines.push(`${path.id} ${path.title} [preserved waypoint:${path.waypoint}]`)
    else if (path.state === 'archived') lines.push(`${path.id} ${path.title} [archived]`)
    else throw new Error(`unknown-state:${path.id}`)
  }
  return lines.join('\n')
}