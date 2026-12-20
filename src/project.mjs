// src/project.mjs
// Experimental request-only projection (design docs/design/cmp.md, step 4).
//
// Pure function: zero I/O, zero mutation of the input request. Ownership of a
// message is decided exclusively by its native id appearing in a path's
// messageIds (step 1: never reconstruct ownership by matching text).
// Messages with an unmapped id are never silently dropped: selective mode
// stops with a reason (design R5).
//
// Return shape:
//   {request: projectedRequest, bypass: null}        on success
//   {request: <same input reference>, bypass: reason} when selective mode stops

// Known path states (data contract): exactly one path is "full" (active);
// "preserved" paths keep a waypoint reference; "archived" paths keep their
// title only; "evicted" paths are absent from the projection.
const STATES = new Set(['full', 'preserved', 'archived', 'evicted'])

// Known message roles for the projection envelope. "summary" marks a summary
// message (unit card D11); all others follow the OpenAI chat message shape.
const ROLES = new Set(['system', 'developer', 'user', 'assistant', 'tool', 'summary'])

const isPlainObject = value => typeof value === 'object' && value !== null && !Array.isArray(value)

// Hook-time tool continuation shape (LN-023, D re-grade lane): a tool message
// WITHOUT tool_call_id. Observed live: the host sends tool messages at
// context-hook time carrying exactly ["role","content"] — no id, no
// tool_call_id — and restores the tool envelope after the context hook (the
// wire body carries tool_call_id). Such messages are never dropped and never
// paired by inference; they pass through unchanged under the fate of the
// assistant exchange they continue (see the tail selection below).
const isUnpairedTool = message => message.role === 'tool' && !message.tool_call_id

// Escape a path id for use inside a RegExp (ids are opaque local keys).
const escapeRe = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function projectRequest(request, binding) {
  if (!isPlainObject(request) || !Array.isArray(request.messages) || request.messages.length === 0) {
    return {request, bypass: 'bad-request'}
  }
  if (!isPlainObject(binding) || typeof binding.active !== 'string' || !binding.active
      || !Array.isArray(binding.paths)) {
    return {request, bypass: 'bad-binding'}
  }
  // Bind ids to paths once. Duplicate path ids or an id owned by two paths
  // have no stable identity: stop selective mode.
  const owner = new Map()
  for (const path of binding.paths) {
    if (!isPlainObject(path) || typeof path.id !== 'string' || !path.id
        || typeof path.title !== 'string' || !STATES.has(path.state)
        || !Array.isArray(path.messageIds)
        || path.messageIds.some(id => typeof id !== 'string' || !id)) {
      return {request, bypass: 'bad-binding'}
    }
    if (binding.paths.some(other => other !== path && other.id === path.id)) {
      return {request, bypass: `duplicate-path:${path.id}`}
    }
    for (const id of path.messageIds) {
      if (owner.has(id)) return {request, bypass: `ambiguous-id:${id}`}
      owner.set(id, path.id)
    }
  }
  const full = binding.paths.filter(path => path.state === 'full')
  if (full.length !== 1 || full[0].id !== binding.active) return {request, bypass: 'bad-full'}
  if (!binding.paths.some(path => path.id === binding.active)) {
    return {request, bypass: `unknown-active:${binding.active}`}
  }
  // Waypoints are optional, keyed by path id. Every key must name a known
  // path; every value must be a string or plain object (waypoint body).
  if (binding.waypoints !== undefined) {
    if (!isPlainObject(binding.waypoints)) return {request, bypass: 'bad-binding'}
    for (const [key, value] of Object.entries(binding.waypoints)) {
      if (!binding.paths.some(path => path.id === key)) return {request, bypass: `unknown-waypoint:${key}`}
      if (typeof value !== 'string' && !isPlainObject(value)) return {request, bypass: `bad-waypoint:${key}`}
    }
  }

  // Envelope validation (unit card D07, design R5): unknown provider shapes
  // are never guessed or silently dropped. Known message fields:
  //   role, content, id, name, tool_calls, tool_call_id, metadata, refusal.
  // Known roles: system, developer, user, assistant, tool, summary.
  // content: string | null | array of plain objects.
  // tool_calls: array of {id: string, type?: string, function: {name?, arguments?}}.
  // metadata: object whose fields are a subset of
  //   {kind: 'summary' (known kind allowlist), path?: string, scope?: string}.
  // A tool message carries a tool_call_id, or is a hook-time continuation
  // message without one (LN-023 pass-through, see below); a summary must
  // carry string content. Any other field, role or shape bypasses with its
  // index.
  const MESSAGE_FIELDS = new Set(['role', 'content', 'id', 'name', 'tool_calls', 'tool_call_id', 'metadata', 'refusal'])
  const TOOL_CALL_FIELDS = new Set(['id', 'type', 'function'])
  const FUNCTION_FIELDS = new Set(['name', 'arguments'])
  const METADATA_FIELDS = new Set(['kind', 'path', 'scope'])
  const METADATA_KINDS = new Set(['summary'])
  for (let index = 0; index < request.messages.length; index++) {
    const message = request.messages[index]
    if (!isPlainObject(message)) return {request, bypass: `unknown-envelope:${index}`}
    for (const field of Object.keys(message)) {
      if (!MESSAGE_FIELDS.has(field)) return {request, bypass: `unknown-envelope:${index}`}
    }
    if (!ROLES.has(message.role)) return {request, bypass: `unknown-envelope:${index}`}
    if ('content' in message) {
      const content = message.content
      if (!(content === null || typeof content === 'string'
        || (Array.isArray(content) && content.every(part => isPlainObject(part))))) {
        return {request, bypass: `unknown-envelope:${index}`}
      }
    }
    if ('id' in message && typeof message.id !== 'string') return {request, bypass: `unknown-envelope:${index}`}
    if ('name' in message && typeof message.name !== 'string') return {request, bypass: `unknown-envelope:${index}`}
    if ('refusal' in message && message.refusal !== null && typeof message.refusal !== 'string') {
      return {request, bypass: `unknown-envelope:${index}`}
    }
    if ('tool_call_id' in message && typeof message.tool_call_id !== 'string') {
      return {request, bypass: `unknown-envelope:${index}`}
    }
    // A tool message WITHOUT tool_call_id is the hook-time continuation shape
    // (LN-023): accepted as pass-through here; its fate is decided positionally
    // in the tail selection below (isUnpairedTool). All other envelope checks
    // are unchanged.
    if ('tool_calls' in message) {
      if (!Array.isArray(message.tool_calls)) return {request, bypass: `unknown-envelope:${index}`}
      for (const call of message.tool_calls) {
        if (!isPlainObject(call)) return {request, bypass: `unknown-envelope:${index}`}
        for (const field of Object.keys(call)) {
          if (!TOOL_CALL_FIELDS.has(field)) return {request, bypass: `unknown-envelope:${index}`}
        }
        if (typeof call.id !== 'string' || !call.id) return {request, bypass: `unknown-envelope:${index}`}
        if ('type' in call && typeof call.type !== 'string') return {request, bypass: `unknown-envelope:${index}`}
        if ('function' in call) {
          if (!isPlainObject(call.function)) return {request, bypass: `unknown-envelope:${index}`}
          for (const field of Object.keys(call.function)) {
            if (!FUNCTION_FIELDS.has(field)) return {request, bypass: `unknown-envelope:${index}`}
            if (typeof call.function[field] !== 'string') return {request, bypass: `unknown-envelope:${index}`}
          }
        }
      }
    }
    if ('metadata' in message) {
      if (!isPlainObject(message.metadata)) return {request, bypass: `unknown-envelope:${index}`}
      for (const field of Object.keys(message.metadata)) {
        if (!METADATA_FIELDS.has(field)) return {request, bypass: `unknown-envelope:${index}`}
        if (typeof message.metadata[field] !== 'string') return {request, bypass: `unknown-envelope:${index}`}
      }
      if ('kind' in message.metadata && !METADATA_KINDS.has(message.metadata.kind)) {
        return {request, bypass: `unknown-envelope:${index}`}
      }
    }
    const isSummary = message.role === 'summary' || ('metadata' in message && message.metadata?.kind === 'summary')
    if (isSummary && typeof message.content !== 'string') return {request, bypass: `unknown-envelope:${index}`}
  }

  // The current request is the last message: a user turn, or a hook-time tool
  // continuation message (LN-023 — the host may send a tool result as the last
  // message). Either way it is never dropped.
  const current = request.messages[request.messages.length - 1]
  if (!isPlainObject(current)) return {request, bypass: 'bad-current'}
  if (current.role !== 'user' && !isUnpairedTool(current)) return {request, bypass: 'bad-current'}

  // Every non-system message must carry a mapped id. System messages are
  // host envelope: preserved verbatim, exempt from id mapping. Hook-time tool
  // continuation messages carry no id (LN-023): exempt here; their fate is
  // decided positionally in the tail selection below, never silently dropped.
  for (const message of request.messages) {
    if (message.role === 'system') continue
    if (message.role === 'tool' && !message.id) continue
    if (!owner.has(message.id)) return {request, bypass: `unmapped-id:${message.id}`}
  }

  // Group validation: an assistant message with tool_calls opens a group;
  // each tool message with tool_call_id closes the call with that id. The
  // assistant message plus ALL its results is one indivisible exchange,
  // kept in provider (array) order. Parallel calls are one group with all
  // results retained. A call with a missing result (in-flight) cannot be
  // kept indivisible: bypass, input untouched.
  const calls = new Map()
  const results = new Map()
  for (const message of request.messages) {
    if (message.role === 'assistant' && Array.isArray(message.tool_calls)) {
      for (const call of message.tool_calls) {
        if (!isPlainObject(call) || typeof call.id !== 'string' || !call.id) return {request, bypass: 'bad-message'}
        if (calls.has(call.id)) return {request, bypass: `duplicate-call:${call.id}`}
        calls.set(call.id, message)
      }
    } else if (message.role === 'tool' && isUnpairedTool(message)) {
      // Hook-time continuation (LN-023): never paired by inference; the fate
      // of the assistant it continues decides its fate (tail selection below).
      continue
    } else if (message.role === 'tool') {
      if (typeof message.tool_call_id !== 'string' || !message.tool_call_id) return {request, bypass: 'bad-message'}
      if (results.has(message.tool_call_id)) return {request, bypass: `duplicate-result:${message.tool_call_id}`}
      results.set(message.tool_call_id, message)
    }
  }
  // Incomplete groups: every call needs exactly one result.
  for (const [callId] of calls) {
    if (!results.has(callId)) return {request, bypass: `incomplete-group:${callId}`}
  }
  // Orphan results: every result needs exactly one call in the history.
  for (const [toolCallId] of results) {
    if (!calls.has(toolCallId)) return {request, bypass: `orphan-result:${toolCallId}`}
  }
  // One indivisible exchange: every member of a group must be bound to the
  // same path, so the group is kept whole in the active tail or dropped
  // whole with its path. A split group cannot be kept intact: bypass.
  for (const [callId, assistant] of calls) {
    if (owner.get(assistant.id) !== owner.get(results.get(callId).id)) return {request, bypass: `split-group:${callId}`}
  }

  // Summary attribution (unit card D11): a summary must trace to one path.
  // An explicit scope (metadata.path or metadata.scope) names that path and
  // the summary is kept. Without a scope, a summary whose content references
  // more than one path id is mixed and untraceable: bypass, never claim
  // isolation. A single-path (or zero-path) reference stays with its id-bound
  // path.
  for (let index = 0; index < request.messages.length; index++) {
    const message = request.messages[index]
    const isSummary = message.role === 'summary' || ('metadata' in message && message.metadata?.kind === 'summary')
    if (!isSummary) continue
    const scope = message.metadata?.path ?? message.metadata?.scope
    if (scope !== undefined) {
      if (!binding.paths.some(path => path.id === scope)) return {request, bypass: `unknown-envelope:${index}`}
      // The declared scope must agree with the id-bound path, otherwise the
      // summary's attribution is ambiguous and mixed.
      if (message.role !== 'system' && owner.get(message.id) !== scope) return {request, bypass: 'mixed-summary'}
      continue
    }
    let referenced = 0
    for (const path of binding.paths) {
      if (new RegExp(`\\b${escapeRe(path.id)}\\b`).test(message.content)) referenced++
    }
    if (referenced >= 2) return {request, bypass: 'mixed-summary'}
  }

  // Chronological active tail: only messages bound to the active path, in
  // original order, never duplicated with the current request. Hook-time tool
  // continuation messages (no id, LN-023) inherit the fate of the assistant
  // they continue, decided positionally: kept when that assistant is on the
  // active path, dropped with it otherwise. Without a preceding assistant the
  // fate is undecidable: bypass, never dropped silently.
  const system = []
  const tail = []
  let lastAssistant = null
  for (let index = 0; index < request.messages.length; index++) {
    const message = request.messages[index]
    if (message.role === 'system') { system.push(message); continue }
    if (message.role === 'assistant') lastAssistant = message
    if (message === current) continue
    if (message.role === 'tool' && !message.id) {
      if (!lastAssistant) return {request, bypass: `unpaired-tool:${index}`}
      if (owner.get(lastAssistant.id) === binding.active) tail.push(message)
      continue
    }
    if (owner.get(message.id) === binding.active) tail.push(message)
  }

  // Compact map: deterministic, title-only lines. Evicted paths are absent
  // (design contract: full=active, preserved=waypoint, archived=title,
  // evicted=absent).
  const mapLines = binding.paths
    .filter(path => path.state !== 'evicted')
    .map(path => `${path.id} ${path.title} [${path.state === 'full' ? 'active' : path.state}]`)

  // Selected waypoint notes: the active path and preserved waypoint
  // references, in binding order. Archived and evicted paths carry no body,
  // so they are never emitted here.
  const waypointNotes = []
  if (binding.waypoints !== undefined) {
    for (const path of binding.paths) {
      if (path.state !== 'full' && path.state !== 'preserved') continue
      const waypoint = binding.waypoints[path.id]
      if (waypoint === undefined) continue
      const body = typeof waypoint === 'string' ? waypoint : JSON.stringify(waypoint)
      // Array content (D-lane run-2): the host transforms every message
      // content with .map, so injected parts must match the host's own
      // message shape. String content failed every projected turn with
      // "s.content.map is not a function".
      waypointNotes.push({role: 'system', content: [{type: 'text', text: `[CMP waypoint ${path.id}]\n${body}`}]})
    }
  }

  const messages = [
    ...system,
    {role: 'system', content: [{type: 'text', text: `[CMP map]\n${mapLines.join('\n')}`}]},
    ...waypointNotes,
    ...tail,
    current
  ]
  return {request: {...request, messages}, bypass: null}
}

export function computeBudget({context, outputReserve = 0, hostEnvelope = 0, safetyMargin = 0, mandatory = {}, optional = {}, tokenizer = null} = {}) {
  const values = [context, outputReserve, hostEnvelope, safetyMargin]
  if (values.some(value => !Number.isFinite(value) || value < 0)) return {ok: false, reason: 'bad-budget-input'}
  const available = context - outputReserve - hostEnvelope - safetyMargin
  const mandatoryTotal = Object.values(mandatory).reduce((sum, value) => sum + (Number.isFinite(value) && value >= 0 ? value : 0), 0)
  const diagnostics = {available, mandatory: mandatoryTotal, optional: Object.values(optional).reduce((sum, value) => sum + (Number.isFinite(value) && value >= 0 ? value : 0), 0), tokenizer: tokenizer ? 'counted' : 'diagnostic'}
  if (mandatoryTotal > available) return {ok: false, reason: 'budget-overflow:mandatory', diagnostics}
  return {ok: true, reason: null, diagnostics}
}

export function applyBudget({mandatory = {}, optional = [], available = 0, tokenizer = null} = {}) {
  if (!Number.isFinite(available) || available < 0) return {items: [], bypass: 'bad-budget-input'}
  const mandatoryTotal = Object.values(mandatory).reduce((sum, value) => sum + value, 0)
  if (mandatoryTotal > available) return {items: [], bypass: 'budget-overflow:mandatory'}
  const seen = new Set()
  const items = optional.filter(item => {
    if (!item || (item.id && seen.has(item.id))) return false
    if (item?.id) seen.add(item.id)
    return true
  })
  let total = mandatoryTotal + items.reduce((sum, item) => sum + (item.cost ?? 0), 0)
  while (total > available && items.length) total -= items.pop().cost ?? 0
  if (total > available) return {items: [], bypass: 'budget-overflow:mandatory'}
  return {items, bypass: null, diagnostic: tokenizer ? 'tokenizer-counted' : 'diagnostic-no-tokenizer'}
}