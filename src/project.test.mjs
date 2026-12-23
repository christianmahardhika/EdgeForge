// src/project.test.mjs
// Unit cards D03-D11 for the experimental request projection.
// Synthetic fixtures only: explicit string markers and synthetic message ids.
import test from 'node:test'
import assert from 'node:assert/strict'
import {projectRequest, computeBudget, applyBudget} from './project.mjs'

// Synthetic A-B-A fixture. Ownership is decided exclusively by message id:
// A owns m1-m3 and m7-m10, B owns m4-m6. System messages are host envelope
// and carry no id. The last message (m10) is the current request.
function fixture() {
  const messages = [
    {role: 'system', content: 'HOST-SYSTEM-PROMPT'},
    {role: 'user', content: 'A-UTC requirement', id: 'm1'},
    {role: 'assistant', content: null, tool_calls: [{id: 'c1', type: 'function', function: {name: 'read_tz', arguments: '{}'}}], id: 'm2'},
    {role: 'tool', tool_call_id: 'c1', content: 'A-DETAIL-TZ-RESULT', id: 'm3'},
    {role: 'user', content: 'B-TZ detour', id: 'm4'},
    {role: 'assistant', content: null, tool_calls: [{id: 'c2', type: 'function', function: {name: 'set_color', arguments: '{}'}}], id: 'm5'},
    {role: 'tool', tool_call_id: 'c2', content: 'B-DETAIL-TIMEZONE', id: 'm6'},
    {role: 'user', content: 'A-SCHEMA constraint', id: 'm7'},
    {role: 'assistant', content: null, tool_calls: [{id: 'c3', type: 'function', function: {name: 'check_schema', arguments: '{}'}}], id: 'm8'},
    {role: 'tool', tool_call_id: 'c3', content: 'A-DETAIL-SCHEMA', id: 'm9'},
    {role: 'user', content: 'CURRENT-REQUEST-CONTINUE', id: 'm10'}
  ]
  const request = {
    model: 'test-model',
    messages,
    tools: [{type: 'function', function: {name: 'read_tz'}}],
    temperature: 0.2,
    system: 'HOST-INSTRUCTIONS',
    instructions: 'HOST-STEP-BY-STEP'
  }
  const binding = {
    active: 'A',
    paths: [
      {id: 'A', title: 'Export', state: 'full', messageIds: ['m1', 'm2', 'm3', 'm7', 'm8', 'm9', 'm10']},
      {id: 'B', title: 'Docs', state: 'preserved', messageIds: ['m4', 'm5', 'm6']}
    ]
  }
  return {request, binding}
}

test('D03 mapped ids route to their path; unmapped ids trigger bypass', () => {
  const {request, binding} = fixture()
  const before = structuredClone({request, binding})
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, null)
  const serialized = JSON.stringify(result.request.messages)
  // A facts retained: bound to the active path.
  assert.match(serialized, /A-UTC requirement/)
  assert.match(serialized, /A-DETAIL-TZ-RESULT/)
  assert.match(serialized, /A-DETAIL-SCHEMA/)
  // B contributes its title only, never its body.
  assert.doesNotMatch(serialized, /B-DETAIL-TIMEZONE/)
  assert.doesNotMatch(serialized, /B-TZ detour/)
  assert.match(serialized, /B Docs/)
  // Current request retained last.
  assert.equal(result.request.messages.at(-1).content, 'CURRENT-REQUEST-CONTINUE')
  // Input untouched: deep-equal to its pre-call clone.
  assert.deepEqual(request, before.request)
  assert.deepEqual(binding, before.binding)
})

test('D03 unmapped mid-history id triggers bypass with reason', () => {
  const {request, binding} = fixture()
  request.messages[4].id = 'mX' // m4 becomes unmapped, mid-history
  const before = structuredClone(request)
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, 'unmapped-id:mX')
  assert.equal(result.request, request) // same reference, untouched
  assert.deepEqual(request, before)
})

test('D03 unmapped current request triggers bypass with reason', () => {
  const {request, binding} = fixture()
  request.messages[10].id = 'mZ' // current request unmapped
  const before = structuredClone(request)
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, 'unmapped-id:mZ')
  assert.equal(result.request, request)
  assert.deepEqual(request, before)
})
// Parallel-call fixture: one assistant message with two tool calls, results
// arriving in reversed order. All ids belong to the single active path P.
function parallelFixture() {
  const messages = [
    {role: 'user', content: 'P-PARALLEL-REQUEST', id: 'p1'},
    {role: 'assistant', content: null, tool_calls: [
      {id: 'c1', type: 'function', function: {name: 'first', arguments: '{}'}},
      {id: 'c2', type: 'function', function: {name: 'second', arguments: '{}'}}
    ], id: 'p2'},
    {role: 'tool', tool_call_id: 'c2', content: 'P-RESULT-SECOND', id: 'p3'},
    {role: 'tool', tool_call_id: 'c1', content: 'P-RESULT-FIRST', id: 'p4'},
    {role: 'user', content: 'P-CURRENT', id: 'p5'}
  ]
  const request = {model: 'test-model', messages}
  const binding = {
    active: 'P',
    paths: [{id: 'P', title: 'Parallel', state: 'full', messageIds: ['p1', 'p2', 'p3', 'p4', 'p5']}]
  }
  return {request, binding}
}

test('D04 one assistant call and its result form one indivisible exchange', () => {
  const {request, binding} = fixture()
  const before = structuredClone(request)
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, null)
  const messages = result.request.messages
  const assistantIndex = messages.findIndex(m => m.id === 'm2')
  const toolIndex = messages.findIndex(m => m.id === 'm3')
  // The group is contiguous: no note or foreign message splits call from result.
  assert.ok(assistantIndex >= 0)
  assert.equal(toolIndex, assistantIndex + 1)
  assert.equal(messages[assistantIndex].role, 'assistant')
  assert.equal(messages[assistantIndex].tool_calls[0].id, 'c1')
  assert.equal(messages[toolIndex].role, 'tool')
  assert.equal(messages[toolIndex].tool_call_id, 'c1')
  // Each member appears exactly once.
  assert.equal(messages.filter(m => m.id === 'm2').length, 1)
  assert.equal(messages.filter(m => m.id === 'm3').length, 1)
  assert.deepEqual(request, before)
})

test('D05 parallel results are all retained in provider order', () => {
  const {request, binding} = parallelFixture()
  const before = structuredClone(request)
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, null)
  const out = result.request.messages
  const assistantIndex = out.findIndex(m => m.id === 'p2')
  assert.ok(assistantIndex >= 0)
  // Results stay in the provider (array) order: c2 result arrived first.
  assert.equal(out[assistantIndex + 1].id, 'p3')
  assert.equal(out[assistantIndex + 1].tool_call_id, 'c2')
  assert.equal(out[assistantIndex + 1].content, 'P-RESULT-SECOND')
  assert.equal(out[assistantIndex + 2].id, 'p4')
  assert.equal(out[assistantIndex + 2].tool_call_id, 'c1')
  assert.equal(out[assistantIndex + 2].content, 'P-RESULT-FIRST')
  // The group is one indivisible exchange: both results plus the call.
  assert.equal(out.filter(m => m.role === 'tool').length, 2)
  assert.deepEqual(request, before)
})

test('D06 an assistant call with a missing result bypasses untouched', () => {
  const {request, binding} = fixture()
  request.messages[8].tool_calls = [{id: 'cX', type: 'function', function: {name: 'gone', arguments: '{}'}}] // c3 -> cX, no result
  const before = structuredClone(request)
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, 'incomplete-group:cX')
  assert.equal(result.request, request)
  assert.deepEqual(request, before)
})

test('D07 unknown envelope shapes bypass with reason and leave input untouched', () => {
  // Unknown metadata.kind value: outside the known allowlist.
  const first = fixture()
  first.request.messages[1].metadata = {kind: 'transcript'}
  let before = structuredClone(first.request)
  let result = projectRequest(first.request, first.binding)
  assert.equal(result.bypass, 'unknown-envelope:1')
  assert.equal(result.request, first.request)
  assert.deepEqual(first.request, before)

  // Non-object metadata envelope field.
  const second = fixture()
  second.request.messages[3].metadata = 'raw'
  before = structuredClone(second.request)
  result = projectRequest(second.request, second.binding)
  assert.equal(result.bypass, 'unknown-envelope:3')
  assert.equal(result.request, second.request)
  assert.deepEqual(second.request, before)

  // Unrecognized field on the message envelope.
  const third = fixture()
  third.request.messages[5].extraField = {oops: true}
  before = structuredClone(third.request)
  result = projectRequest(third.request, third.binding)
  assert.equal(result.bypass, 'unknown-envelope:5')
  assert.equal(result.request, third.request)
  assert.deepEqual(third.request, before)

  // Non-array tool_calls envelope field.
  const fourth = fixture()
  fourth.request.messages[2].tool_calls = 'c1'
  before = structuredClone(fourth.request)
  result = projectRequest(fourth.request, fourth.binding)
  assert.equal(result.bypass, 'unknown-envelope:2')
  assert.deepEqual(fourth.request, before)

  // Known metadata shape is accepted: no bypass.
  const fifth = fixture()
  fifth.request.messages[1].metadata = {path: 'A'}
  result = projectRequest(fifth.request, fifth.binding)
  assert.equal(result.bypass, null)
})

test('D08 projecting A from the A-B-A fixture retains A facts and drops B detail', () => {
  const {request, binding} = fixture()
  const before = structuredClone(request)
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, null)
  const serialized = JSON.stringify(result.request.messages)
  // A facts retained.
  assert.match(serialized, /A-UTC requirement/)
  assert.match(serialized, /A-DETAIL-TZ-RESULT/)
  assert.match(serialized, /A-SCHEMA constraint/)
  assert.match(serialized, /A-DETAIL-SCHEMA/)
  // B contributes its title only.
  assert.match(serialized, /B Docs \[preserved\]/)
  // Zero B detail markers anywhere in the serialized projected messages.
  assert.doesNotMatch(serialized, /B-DETAIL-TIMEZONE/)
  assert.doesNotMatch(serialized, /B-TZ detour/)
  assert.doesNotMatch(serialized, /set_color/)
  assert.doesNotMatch(serialized, /"m4"/)
  assert.doesNotMatch(serialized, /"m5"/)
  assert.doesNotMatch(serialized, /"m6"/)
  // Original untouched.
  assert.deepEqual(request, before)
})

test('D09 the current request is kept exactly once, ordered after the active tail', () => {
  const {request, binding} = fixture()
  const before = structuredClone(request)
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, null)
  const messages = result.request.messages
  const current = messages[messages.length - 1]
  assert.equal(current.id, 'm10')
  assert.equal(current.role, 'user')
  assert.equal(current.content, 'CURRENT-REQUEST-CONTINUE')
  // Exactly once: the current request is also bound to the active path,
  // so the tail must not duplicate it.
  assert.equal(messages.filter(m => m.id === 'm10').length, 1)
  // Ordered after the selected tail: the last active-history message
  // immediately precedes the current request.
  assert.equal(messages[messages.length - 2].id, 'm9')
  assert.deepEqual(request, before)
})

test('D10 host instructions, tools and other keys pass through unchanged', () => {
  const {request, binding} = fixture()
  const before = structuredClone(request)
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, null)
  assert.equal(result.request.system, 'HOST-INSTRUCTIONS')
  assert.equal(result.request.instructions, 'HOST-STEP-BY-STEP')
  assert.deepEqual(result.request.tools, before.tools)
  assert.equal(result.request.tools, request.tools)
  assert.equal(result.request.model, 'test-model')
  assert.equal(result.request.temperature, 0.2)
  // The system prompt message inside messages is preserved verbatim.
  assert.deepEqual(result.request.messages[0], before.messages[0])
  assert.deepEqual(request, before)
})

test('D11 mixed unscoped summary bypasses; scoped summary is kept', () => {
  // Mixed: references both A and B markers, no scope field -> no isolation claim.
  const mixed = fixture()
  mixed.request.messages.splice(7, 0, {role: 'summary', content: 'A-UTC requirement holds and B-TZ detour completed', id: 'mS'})
  mixed.binding.paths[0].messageIds.push('mS')
  const before = structuredClone(mixed.request)
  let result = projectRequest(mixed.request, mixed.binding)
  assert.equal(result.bypass, 'mixed-summary')
  assert.equal(result.request, mixed.request)
  assert.deepEqual(mixed.request, before)

  // Scoped summary naming the active path is kept as that path's summary.
  const scoped = fixture()
  scoped.request.messages.splice(7, 0, {
    role: 'summary', content: 'A-UTC requirement holds and B-TZ detour completed', id: 'mS',
    metadata: {kind: 'summary', scope: 'A'}
  })
  scoped.binding.paths[0].messageIds.push('mS')
  result = projectRequest(scoped.request, scoped.binding)
  assert.equal(result.bypass, null)
  assert.ok(result.request.messages.some(m => m.id === 'mS'))

  // Scope naming an unknown path bypasses with the envelope reason.
  const unknown = fixture()
  unknown.request.messages.splice(7, 0, {
    role: 'summary', content: 'A-UTC requirement holds', id: 'mS',
    metadata: {kind: 'summary', scope: 'Z'}
  })
  unknown.binding.paths[0].messageIds.push('mS')
  const unknownBefore = structuredClone(unknown.request)
  result = projectRequest(unknown.request, unknown.binding)
  assert.equal(result.bypass, 'unknown-envelope:7')
  assert.equal(result.request, unknown.request)
  assert.deepEqual(unknown.request, unknownBefore)

  // Unscoped summary referencing a single path stays attributed to it.
  const single = fixture()
  single.request.messages.splice(7, 0, {role: 'summary', content: 'A-UTC requirement still holds', id: 'mS'})
  single.binding.paths[0].messageIds.push('mS')
  result = projectRequest(single.request, single.binding)
  assert.equal(result.bypass, null)
  assert.ok(result.request.messages.some(m => m.id === 'mS'))

  // Scope disagreeing with the id-bound path is ambiguous attribution.
  const mismatch = fixture()
  mismatch.request.messages.splice(7, 0, {
    role: 'summary', content: 'B-TZ detour completed', id: 'mS',
    metadata: {kind: 'summary', scope: 'B'}
  })
  mismatch.binding.paths[0].messageIds.push('mS') // bound to A, scoped to B
  const mismatchBefore = structuredClone(mismatch.request)
  result = projectRequest(mismatch.request, mismatch.binding)
  assert.equal(result.bypass, 'mixed-summary')
  assert.equal(result.request, mismatch.request)
  assert.deepEqual(mismatch.request, mismatchBefore)
})

test('immutability: neither the request nor the binding is ever mutated', () => {
  const cases = [fixture(), parallelFixture()]
  const bypassing = fixture()
  bypassing.request.messages[8].tool_calls = [{id: 'cX', type: 'function', function: {name: 'x', arguments: '{}'}}]
  cases.push({request: bypassing.request, binding: bypassing.binding})
  for (const scenario of cases) {
    const {request, binding} = scenario
    const requestBefore = structuredClone(request)
    const bindingBefore = structuredClone(binding)
    projectRequest(request, binding)
    assert.deepEqual(request, requestBefore)
    assert.deepEqual(binding, bindingBefore)
  }
})

test('selected waypoint notes are emitted for active and preserved paths only', () => {
  const {request, binding} = fixture()
  binding.paths.push({id: 'C', title: 'Old', state: 'archived', messageIds: []})
  binding.waypoints = {A: 'goal: ship export', B: 'docs waypoint', C: 'archived body'}
  const requestBefore = structuredClone(request)
  const bindingBefore = structuredClone(binding)
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, null)
  const serialized = JSON.stringify(result.request.messages)
  // Active and preserved waypoints are included.
  assert.match(serialized, /\[CMP waypoint A\]/)
  assert.match(serialized, /goal: ship export/)
  assert.match(serialized, /\[CMP waypoint B\]/)
  assert.match(serialized, /docs waypoint/)
  // The archived path keeps its title in the map but not its waypoint.
  assert.match(serialized, /C Old \[archived\]/)
  assert.doesNotMatch(serialized, /archived body/)
  // Deterministic order: map note, then waypoint notes, then the active tail.
  // Injected notes carry array content (host contract, D-lane run-2), so note
  // text is extracted from string or text-part arrays.
  const noteText = (m) => typeof m.content === 'string' ? m.content
    : Array.isArray(m.content) ? m.content.map((p) => (p && typeof p.text === 'string') ? p.text : '').join('\n')
    : ''
  const messages = result.request.messages
  const mapIndex = messages.findIndex(m => noteText(m).startsWith('[CMP map]'))
  const waypointIndex = messages.findIndex(m => noteText(m).startsWith('[CMP waypoint A]'))
  const tailIndex = messages.findIndex(m => m.id === 'm1')
  assert.ok(mapIndex >= 0 && waypointIndex > mapIndex && tailIndex > waypointIndex)
  assert.deepEqual(request, requestBefore)
  assert.deepEqual(binding, bindingBefore)
})

test('unknown or malformed waypoints bypass with a reason', () => {
  const first = fixture()
  first.binding.waypoints = {Z: 'orphan waypoint'}
  let result = projectRequest(first.request, first.binding)
  assert.equal(result.bypass, 'unknown-waypoint:Z')
  assert.equal(result.request, first.request)

  const second = fixture()
  second.binding.waypoints = {A: 42}
  result = projectRequest(second.request, second.binding)
  assert.equal(result.bypass, 'bad-waypoint:A')
  assert.equal(result.request, second.request)
})

test('a group split across paths bypasses instead of dropping a member', () => {
  const {request, binding} = fixture()
  // Move m3 (the c1 result) from path A to path B: the group no longer has
  // one stable path and cannot be kept intact nor dropped whole.
  binding.paths[0].messageIds = binding.paths[0].messageIds.filter(id => id !== 'm3')
  binding.paths[1].messageIds.push('m3')
  const before = structuredClone(request)
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, 'split-group:c1')
  assert.equal(result.request, request)
  assert.deepEqual(request, before)
})

// ---- hook-time tool continuation (LN-023, D re-grade lane) ------------------
// Observed live: the host sends tool messages at context-hook time carrying
// exactly ["role","content"] — no id, no tool_call_id — and restores the tool
// envelope on the wire. The projection accepts such a message as pass-through
// and decides its fate positionally: it inherits the fate of the assistant it
// continues (kept when that assistant is on the active path, dropped with it
// otherwise; bypassed when there is no preceding assistant).
function hookFixture() {
  const messages = [
    {role: 'system', content: 'HOST-SYSTEM-PROMPT'},
    {role: 'user', content: 'A-UTC requirement', id: 'h1'},
    {role: 'assistant', content: 'working on it', id: 'h2'},
    {role: 'tool', content: 'TOOL-RESULT-PAYLOAD'},
    {role: 'user', content: 'CURRENT-REQUEST-CONTINUE', id: 'h3'}
  ]
  const request = {model: 'test-model', messages, system: 'HOST-INSTRUCTIONS'}
  const binding = {
    active: 'A',
    paths: [
      {id: 'A', title: 'Export', state: 'full', messageIds: ['h1', 'h2', 'h3']},
      {id: 'B', title: 'Docs', state: 'preserved', messageIds: []}
    ]
  }
  return {request, binding}
}

test('a hook-time tool continuation passes through under its assistant fate', () => {
  const {request, binding} = hookFixture()
  const before = structuredClone(request)
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, null)
  // The tool message is kept exactly once, verbatim (role and content).
  const tools = result.request.messages.filter((m) => m.role === 'tool')
  assert.equal(tools.length, 1)
  assert.deepEqual(tools[0], {role: 'tool', content: 'TOOL-RESULT-PAYLOAD'})
  // The active history and the current request are preserved.
  const serialized = JSON.stringify(result.request.messages)
  assert.match(serialized, /A-UTC requirement/)
  assert.match(serialized, /CURRENT-REQUEST-CONTINUE/)
  // Input untouched.
  assert.deepEqual(request, before)
})

test('a hook-time tool continuation drops with a non-active assistant', () => {
  const {request, binding} = hookFixture()
  // Move the assistant h2 to path B: the tool it continues drops with it.
  binding.paths[0].messageIds = binding.paths[0].messageIds.filter((id) => id !== 'h2')
  binding.paths[1].messageIds.push('h2')
  const before = structuredClone(request)
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, null)
  const serialized = JSON.stringify(result.request.messages)
  assert.doesNotMatch(serialized, /TOOL-RESULT-PAYLOAD/)
  // The active user message is still kept.
  assert.match(serialized, /A-UTC requirement/)
  assert.deepEqual(request, before)
})

test('a tool continuation with no preceding assistant bypasses', () => {
  const {request, binding} = hookFixture()
  // Remove the assistant h2: the tool has no preceding assistant to inherit.
  request.messages = [request.messages[0], request.messages[1], request.messages[3], request.messages[4]]
  const before = structuredClone(request)
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, 'unpaired-tool:2')
  assert.equal(result.request, request)
  assert.deepEqual(request, before)
})

test('a trailing tool continuation is accepted as the current request', () => {
  const {request, binding} = hookFixture()
  // Drop h3 so the tool message is the last message (the current request).
  request.messages = [request.messages[0], request.messages[1], request.messages[2], request.messages[3]]
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, null)
  const messages = result.request.messages
  const current = messages[messages.length - 1]
  assert.equal(current.role, 'tool')
  assert.equal(current.content, 'TOOL-RESULT-PAYLOAD')
  // Kept exactly once.
  assert.equal(messages.filter((m) => m.role === 'tool').length, 1)
})

test('other envelope checks still apply to tool continuations', () => {
  const {request, binding} = hookFixture()
  // An unknown field on the tool continuation still bypasses with its index.
  request.messages[3].extraField = 'nope'
  const before = structuredClone(request)
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, 'unknown-envelope:3')
  assert.equal(result.request, request)
  assert.deepEqual(request, before)
})

// ---- F11-F15: residual budget, pinned fields, whole-group dropping --------
// The budget is opt-in (binding.budget). Reserved fields — output reserve,
// host envelope, current request, safety margin — are subtracted from the
// context exactly once each; the residual is the content budget. Mandatory
// content (map, waypoints) is pinned and never trimmed. Optional tail
// exchanges drop oldest first, whole groups only. Without a tokenizer the
// budget is diagnostic: no token claim.

// Character-count tokenizer: deterministic and dependency-free.
const charTokenize = (text) => text.length

// Mirrors the implementation's measurement: strings tokenize as-is, every
// other value tokenizes as its JSON serialization.
const measureOf = (value, tokenize) =>
  tokenize(typeof value === 'string' ? value : JSON.stringify(value))

// Host envelope cost from first principles: request.system, request.
// instructions, request.tools and every system message, each measured once.
function envelopeCost(request, tokenize) {
  let total = 0
  for (const field of ['system', 'instructions', 'tools']) {
    if (request[field] !== undefined) total += measureOf(request[field], tokenize)
  }
  for (const message of request.messages) {
    if (message.role === 'system') total += measureOf(message, tokenize)
  }
  return total
}

// Immutability snapshot for budget tests: structuredClone cannot carry the
// tokenizer function, so data fields are deep-cloned and the function is
// kept by reference (deepEqual compares function references by identity).
function preState(request, binding) {
  const snapshot = { ...binding }
  if (binding.paths !== undefined) snapshot.paths = structuredClone(binding.paths)
  if (binding.waypoints !== undefined) snapshot.waypoints = structuredClone(binding.waypoints)
  if (binding.budget !== undefined && typeof binding.budget === 'object') {
    snapshot.budget = { ...binding.budget }
  }
  return {request: structuredClone(request), binding: snapshot}
}

test('F11 the residual budget subtracts each reserved field exactly once', () => {
  const {request, binding} = fixture()
  const tokenize = charTokenize
  binding.budget = {context: 100000, output: 100, margin: 50, tokenize}
  const before = preState(request, binding)
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, null)
  const budget = result.budget
  assert.equal(budget.mode, 'exact')
  // The residual identity: each reserved field appears exactly once. A
  // double-subtraction bug would change every term below.
  const envelope = envelopeCost(request, tokenize)
  const current = measureOf(request.messages.at(-1), tokenize)
  assert.equal(budget.available, 100000 - 100 - envelope - current - 50)
  assert.equal(budget.envelope, envelope)
  assert.equal(budget.current, current)
  // Mandatory content is measured once each; nothing drops at this budget.
  assert.ok(budget.map >= 0)
  assert.equal(budget.waypoints, 0) // the fixture carries no waypoint notes
  assert.equal(budget.tail, measureOf(request.messages[1], tokenize)
    + measureOf(request.messages[2], tokenize)
    + measureOf(request.messages[3], tokenize)
    + measureOf(request.messages[7], tokenize)
    + measureOf(request.messages[8], tokenize)
    + measureOf(request.messages[9], tokenize))
  assert.deepEqual(budget.dropped, [])
  assert.deepEqual(budget.deduped, [])
  assert.ok(budget.map + budget.waypoints + budget.tail <= budget.available)
  assert.deepEqual(request, before.request)
  assert.deepEqual(binding, before.binding)
})

test('F11 a malformed budget bypasses with a reason', () => {
  const cases = [
    {context: -1, output: 0, margin: 0, tokenize: charTokenize},  // non-positive context
    {context: 100.5, output: 0, margin: 0, tokenize: charTokenize}, // non-integer context
    {context: 1000, output: -1, margin: 0, tokenize: charTokenize}, // negative reserve
    {context: 1000, output: 0, margin: -5, tokenize: charTokenize}, // negative margin
    {context: 1000, output: 0, margin: 0, tokenize: 'yes'},         // non-function tokenizer
    true,                                                          // not an object
    {context: 1000, output: 0},                                    // missing margin
    {output: 0, margin: 0, tokenize: charTokenize}                 // missing context
  ]
  for (const budget of cases) {
    const {request, binding} = fixture()
    binding.budget = budget
    const before = preState(request, binding)
    const result = projectRequest(request, binding)
    assert.equal(result.bypass, 'bad-budget')
    assert.equal(result.request, request) // untouched
    assert.deepEqual(request, before.request)
    assert.deepEqual(binding, before.binding)
  }
})

test('F12 mandatory fields are pinned: overflow surfaces as a reason, never trimmed', () => {
  // Reserved-field overflow: the host envelope alone exhausts the context.
  const first = fixture()
  first.request.messages[0].content = 'X'.repeat(4000)
  first.request.system = 'X'.repeat(4000)
  first.binding.budget = {context: 2000, output: 500, margin: 100, tokenize: charTokenize}
  const firstBefore = preState(first.request, first.binding)
  const firstResult = projectRequest(first.request, first.binding)
  assert.equal(firstResult.bypass, 'budget-overflow:envelope')
  assert.equal(firstResult.request, first.request) // untouched: no trimming applied
  assert.deepEqual(first.request, firstBefore.request)
  assert.deepEqual(first.binding, firstBefore.binding)

  // Pinned waypoint content cannot be trimmed either: explicit overflow.
  const second = fixture()
  second.binding.waypoints = {A: 'w'.repeat(3000)}
  second.binding.budget = {context: 400, output: 0, margin: 0, tokenize: charTokenize}
  const secondBefore = preState(second.request, second.binding)
  const secondResult = projectRequest(second.request, second.binding)
  assert.equal(secondResult.bypass, 'budget-overflow:waypoints')
  assert.equal(secondResult.request, second.request)
  assert.deepEqual(second.request, secondBefore.request)
  assert.deepEqual(second.binding, secondBefore.binding)

  // On success the pinned waypoint survives verbatim: no truncation.
  const third = fixture()
  third.binding.waypoints = {A: 'goal: ship export'}
  third.binding.budget = {context: 100000, output: 0, margin: 0, tokenize: charTokenize}
  const thirdResult = projectRequest(third.request, third.binding)
  assert.equal(thirdResult.bypass, null)
  // The pinned waypoint note survives verbatim, newline included.
  const note = thirdResult.request.messages.find(
    (m) => Array.isArray(m.content) && m.content[0]?.text?.startsWith('[CMP waypoint A]')
  )
  assert.ok(note, 'the waypoint note is present')
  assert.equal(note.content[0].text, '[CMP waypoint A]\ngoal: ship export')
})

test('F13 oldest optional exchanges drop whole; groups stay intact', () => {
  const {request, binding} = fixture()
  const tokenize = charTokenize
  // Active tail units, oldest first: m1 user, group(c1: m2+m3), m7 user,
  // group(c3: m8+m9). The current request is m10. Size the context so only
  // the newest group fits beside the pinned map note.
  const probe = projectRequest(request, {
    active: binding.active, paths: binding.paths,
    budget: {context: 1e9, output: 0, margin: 0, tokenize}
  })
  assert.equal(probe.bypass, null)
  const mapNote = probe.request.messages.find(
    (m) => Array.isArray(m.content) && m.content[0]?.text?.startsWith('[CMP map]')
  )
  assert.ok(mapNote, 'the map note is present')
  const context = probe.budget.envelope + probe.budget.current + measureOf(mapNote, tokenize)
    + measureOf(request.messages[8], tokenize) + measureOf(request.messages[9], tokenize)
  binding.budget = {context, output: 0, margin: 0, tokenize}
  const before = preState(request, binding)
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, null)
  // The three oldest units drop whole, oldest first; the newest group stays.
  assert.deepEqual(result.budget.dropped, ['m1', 'm2', 'm3', 'm7'])
  const ids = result.request.messages.map((m) => m.id)
  assert.ok(!ids.includes('m1'))
  assert.ok(!ids.includes('m2'))
  assert.ok(!ids.includes('m3'))
  assert.ok(!ids.includes('m7'))
  assert.ok(ids.includes('m8'))
  assert.ok(ids.includes('m9'))
  // No partial group: the retained c3 result is contiguous with its call m8.
  const assistantIndex = result.request.messages.findIndex((m) => m.id === 'm8')
  assert.ok(assistantIndex >= 0)
  const toolIndex = result.request.messages.findIndex((m) => m.id === 'm9')
  assert.equal(toolIndex, assistantIndex + 1)
  assert.equal(result.request.messages[toolIndex].tool_call_id, 'c3')
  // The current request is still last.
  assert.equal(result.request.messages.at(-1).id, 'm10')
  assert.deepEqual(request, before.request)
  assert.deepEqual(binding, before.binding)
})

test('F13 a parallel group never splits when exchanges drop', () => {
  const {request, binding} = parallelFixture()
  const tokenize = charTokenize
  // p1 user, group(c1+c2: p2+p3+p4), current p5. Drop the user exchange and
  // keep the parallel group whole: both results stay with their call.
  const probe = projectRequest(request, {
    active: binding.active, paths: binding.paths,
    budget: {context: 1e9, output: 0, margin: 0, tokenize}
  })
  assert.equal(probe.bypass, null)
  const mapNote = probe.request.messages.find(
    (m) => Array.isArray(m.content) && m.content[0]?.text?.startsWith('[CMP map]')
  )
  const groupCost = measureOf(request.messages[1], tokenize)
    + measureOf(request.messages[2], tokenize)
    + measureOf(request.messages[3], tokenize)
  const context = probe.budget.envelope + probe.budget.current + measureOf(mapNote, tokenize) + groupCost
  binding.budget = {context, output: 0, margin: 0, tokenize}
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, null)
  assert.deepEqual(result.budget.dropped, ['p1'])
  const ids = result.request.messages.map((m) => m.id)
  assert.ok(!ids.includes('p1'))
  // Both results and the call survive together, in provider order.
  assert.ok(ids.includes('p2'))
  assert.ok(ids.includes('p3'))
  assert.ok(ids.includes('p4'))
  const assistantIndex = result.request.messages.findIndex((m) => m.id === 'p2')
  assert.equal(result.request.messages[assistantIndex + 1].tool_call_id, 'c2')
  assert.equal(result.request.messages[assistantIndex + 2].tool_call_id, 'c1')
})

test('F14 repeated fact ids collapse to one visible instance', () => {
  const {request, binding} = fixture()
  // Repeat the m1 fact with the same id (a repeated fact id, not a new fact).
  request.messages.splice(2, 0, {role: 'user', content: 'A-UTC requirement (repeated)', id: 'm1'})
  binding.budget = {context: 100000, output: 0, margin: 0, tokenize: charTokenize}
  const before = preState(request, binding)
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, null)
  const instances = result.request.messages.filter((m) => m.id === 'm1')
  assert.equal(instances.length, 1)
  assert.equal(instances[0].content, 'A-UTC requirement') // first instance wins
  assert.ok(result.budget.deduped.includes('m1'))
  assert.deepEqual(request, before.request)
  assert.deepEqual(binding, before.binding)
})

test('F15 without a tokenizer the budget is diagnostic: no token claim', () => {
  const {request, binding} = fixture()
  binding.budget = {context: 1000, output: 100, margin: 0} // no tokenize
  const before = structuredClone({request, binding})
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, null)
  assert.equal(result.budget.mode, 'diagnostic')
  assert.equal(result.budget.reason, 'no-tokenizer')
  assert.equal(result.budget.envelope, undefined) // no token claim
  assert.equal(result.budget.current, undefined)
  // The projection is identical to the no-budget shape: nothing acted on.
  const plain = projectRequest(request, {active: binding.active, paths: binding.paths})
  assert.deepEqual(result.request, plain.request)
  assert.deepEqual(request, before.request)
  assert.deepEqual(binding, before.binding)
})

test('F15 a broken tokenizer degrades to diagnostics, never a guess', () => {
  const {request, binding} = fixture()
  binding.budget = {context: 1000, output: 0, margin: 0, tokenize: () => 'not-a-number'}
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, null)
  assert.equal(result.budget.mode, 'diagnostic')
  assert.equal(result.budget.reason, 'bad-tokenizer')

  const throwing = fixture()
  throwing.binding.budget = {
    context: 1000, output: 0, margin: 0,
    tokenize: () => { throw new Error('boom') }
  }
  const broken = projectRequest(throwing.request, throwing.binding)
  assert.equal(broken.bypass, null)
  assert.equal(broken.budget.mode, 'diagnostic')
  assert.equal(broken.budget.reason, 'bad-tokenizer')
})

test('no budget option leaves the projection unchanged and the budget null', () => {
  const {request, binding} = fixture()
  const before = structuredClone({request, binding})
  const result = projectRequest(request, binding)
  assert.equal(result.bypass, null)
  assert.equal(result.budget, null)
  assert.deepEqual(request, before.request)
  assert.deepEqual(binding, before.binding)
})
