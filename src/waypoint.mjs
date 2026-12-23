// Waypoint bodies: parsing, validation and bounded untrusted rendering
// (design docs/design/cmp.md, data contract line 25; turn algorithm steps 2
// and 5; unit cards F01-F10).
//
// Pure module: zero I/O, zero mutation of inputs. Every reject carries a
// reason (R5); no function returns an approval (R1: the plugin never grants
// approval, marks a task done from prose, or replaces the planner).
//
// Recorded format decision (line-based waypoint body grammar). Waypoint
// bodies are the Markdown under `## <waypointId>` headings in a snapshot
// (frozen layout: src/snapshot.mjs). A body is a sequence of trimmed
// `key: value` lines; blank lines are ignored. Known keys:
//   goal: <text>                 the goal (required for resume, F01)
//   next: <text>                 the next action
//   mode: planning | execution   (design R3)
//   spec: <ID>@<rev>             spec id and revision claim (rev >= 1)
//   task: <id> <status>          status is ready | blocked | done
//   hard: <subject>=<value> source:<sourceId>
//   decision: <id> <text>        an explicit decision
//   supersedes: <id>             attaches to the most recent preceding
//                                decision and must name an earlier decision
//   artifact: <name>@<rev>       file proof with recorded revision (rev >= 1)
//   failure: <check>@<rev>       a failed check with its input revision
//   evidence: <check> <status>   status is an integer exit code or "unknown"
// Empty optional lists are allowed. Unknown keys, malformed values and bare
// lines are rejected with reasons; positional reasons (bad-line,
// bad-constraint, ...) carry the 0-based body line index. On any reject the
// result is {waypoint: null, bypass: reason}; nothing is silently dropped.

import {createHash} from 'node:crypto'

const KNOWN_FIELDS = new Set([
  'goal', 'next', 'mode', 'spec', 'task', 'hard', 'decision',
  'supersedes', 'artifact', 'evidence', 'failure'
])

// Design R3: planning mode returns a dependency-ordered plan; execution mode
// takes one ready task. No other mode is known.
const MODES = new Set(['planning', 'execution'])

// Data contract: task status is ready, blocked or done.
const TASK_STATUSES = new Set(['ready', 'blocked', 'done'])

// Character limit for a rendered waypoint note (F10). The limit is recorded
// in every render result; overflow is explicit, never silent.
export const NOTE_LIMIT = 2000

// Extract the body under a `## <waypointId>` heading from a snapshot
// document. The heading match is exact (trimmed equality), so `## wA2` is
// not `## wA`. The body ends at the next `##` heading or the end of the
// document; trailing blank lines are trimmed. Returns null when the heading
// is absent or the body is empty.
export function extractWaypointBody(text, id) {
  if (typeof text !== 'string' || typeof id !== 'string' || !id) return null
  const lines = text.split('\n')
  const heading = `## ${id}`
  let start = -1
  for (let index = 0; index < lines.length; index++) {
    if (lines[index].trim() === heading) {
      start = index
      break
    }
  }
  if (start === -1) return null
  const body = []
  for (let index = start + 1; index < lines.length; index++) {
    if (/^##(\s|$)/.test(lines[index])) break
    body.push(lines[index])
  }
  while (body.length > 0 && body[0].trim() === '') body.shift()
  while (body.length > 0 && body[body.length - 1].trim() === '') body.pop()
  const extracted = body.join('\n')
  return extracted === '' ? null : extracted
}

// Parse a waypoint body into {waypoint, bypass}. The waypoint shape:
//   {goal, next, mode, spec, task, hard, decisions, artifacts, failures,
//    evidence}
// with null for absent scalar fields and empty arrays for absent lists.
// spec: {id, rev}; task: {id, status}; hard: {subject, value, source};
// decisions: {id, text, supersedes}; artifacts: {name, rev};
// failures: {check, rev}; evidence: {check, status} where status is a number
// (exit code) or the string 'unknown' (unknown evidence is not passed, F09).
export function parseWaypoint(body) {
  if (typeof body !== 'string') return {waypoint: null, bypass: 'bad-body'}
  const waypoint = {
    goal: null,
    next: null,
    mode: null,
    spec: null,
    task: null,
    hard: [],
    decisions: [],
    artifacts: [],
    failures: [],
    evidence: []
  }
  const lines = body.split('\n')
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trim()
    if (line === '') continue
    const colon = line.indexOf(':')
    if (colon === -1) return {waypoint: null, bypass: `bad-line:${index}`}
    const key = line.slice(0, colon).trim()
    const value = line.slice(colon + 1).trim()
    if (!KNOWN_FIELDS.has(key)) return {waypoint: null, bypass: `unknown-field:${key}`}
    if (value === '') return {waypoint: null, bypass: `empty-${key}`}
    switch (key) {
      case 'goal':
        waypoint.goal = value
        break
      case 'next':
        waypoint.next = value
        break
      case 'mode':
        if (!MODES.has(value)) return {waypoint: null, bypass: `bad-mode:${value}`}
        waypoint.mode = value
        break
      case 'spec': {
        const match = /^(\S+)@(\d+)$/.exec(value)
        if (!match || Number(match[2]) < 1) return {waypoint: null, bypass: `bad-spec:${value}`}
        waypoint.spec = {id: match[1], rev: Number(match[2])}
        break
      }
      case 'task': {
        const parts = value.split(/\s+/)
        if (parts.length !== 2 || !TASK_STATUSES.has(parts[1])) {
          return {waypoint: null, bypass: `bad-task:${value}`}
        }
        waypoint.task = {id: parts[0], status: parts[1]}
        break
      }
      case 'hard': {
        // Grammar: <subject>=<value> source:<sourceId>. Both parts required.
        const eq = value.indexOf('=')
        const subject = eq === -1 ? '' : value.slice(0, eq).trim()
        const rest = eq === -1 ? '' : value.slice(eq + 1).trim()
        const match = /^(.+) source:(\S+)$/.exec(rest)
        if (!match || !subject || match[1].trim() === '') {
          return {waypoint: null, bypass: `bad-constraint:${index}`}
        }
        waypoint.hard.push({subject, value: match[1].trim(), source: match[2]})
        break
      }
      case 'decision': {
        const parts = value.split(/\s+/)
        if (parts.length < 2 || parts[0] === '') return {waypoint: null, bypass: `bad-decision:${index}`}
        const id = parts[0]
        if (waypoint.decisions.some(other => other.id === id)) {
          return {waypoint: null, bypass: `duplicate-decision:${id}`}
        }
        waypoint.decisions.push({id, text: parts.slice(1).join(' '), supersedes: null})
        break
      }
      case 'supersedes': {
        // The reference attaches to the most recent decision that does not
        // yet carry one, and must name a decision earlier in the same body.
        const target = [...waypoint.decisions].reverse().find(decision => decision.supersedes === null)
        if (!target) return {waypoint: null, bypass: 'supersedes-without-decision'}
        if (!waypoint.decisions.some(decision => decision.id === value)) {
          return {waypoint: null, bypass: `unknown-supersedes:${value}`}
        }
        target.supersedes = value
        break
      }
      case 'artifact': {
        const match = /^(\S+)@(\d+)$/.exec(value)
        if (!match || Number(match[2]) < 1) return {waypoint: null, bypass: `bad-artifact:${index}`}
        waypoint.artifacts.push({name: match[1], rev: Number(match[2])})
        break
      }
      case 'failure': {
        const match = /^(\S+)@(\d+)$/.exec(value)
        if (!match || Number(match[2]) < 1) return {waypoint: null, bypass: `bad-failure:${index}`}
        waypoint.failures.push({check: match[1], rev: Number(match[2])})
        break
      }
      case 'evidence': {
        const parts = value.split(/\s+/)
        if (parts.length !== 2) return {waypoint: null, bypass: `bad-evidence:${index}`}
        const status = parts[1] === 'unknown' ? 'unknown'
          : /^\d+$/.test(parts[1]) ? Number(parts[1])
          : null
        if (status === null) return {waypoint: null, bypass: `bad-evidence:${index}`}
        waypoint.evidence.push({check: parts[0], status})
        break
      }
    }
  }
  return {waypoint, bypass: null}
}

// F01: a missing goal blocks resume. The reason names the defect (R5).
export function checkResume(waypoint) {
  if (!waypoint.goal) return {ok: false, reason: 'missing-goal'}
  return {ok: true, reason: null}
}

// F02: validate the waypoint's spec claim against the current spec.
// current is {id, rev} or null. A different id is a mismatch; a claim older
// than the current revision is stale (blocked); an equal or newer claim is
// kept (R1: a newer explicit revision supersedes stored claims). With no
// claim there is nothing to validate.
export function checkSpec(waypoint, current) {
  if (!waypoint.spec) return {ok: true, reason: null}
  if (!current) return {ok: true, reason: null}
  if (current.id !== waypoint.spec.id) return {ok: false, reason: `spec-mismatch:${waypoint.spec.id}`}
  if (waypoint.spec.rev < current.rev) {
    return {ok: false, reason: `stale-spec:${waypoint.spec.id}@${waypoint.spec.rev}<${current.rev}`}
  }
  return {ok: true, reason: null}
}

// F03/F04: collect inherited hard constraints along the parent chain,
// nearest first (the path itself, then each ancestor upward). The walk is
// unbounded: mandatory inherited constraints survive beyond the three-hop
// waypoint restore limit (turn algorithm step 2). Siblings are never walked:
// independent siblings never inherit each other's constraints (design line
// 25). `bodies` maps waypoint id -> body text. Returns
// {constraints, bypass}; each constraint is
// {pathId, waypointId, subject, value, source, resolved}.
export function collectConstraints(meta, bodies, pathId) {
  if (!meta || !Array.isArray(meta.paths)) return {constraints: [], bypass: 'bad-meta'}
  const start = meta.paths.find(path => path.id === pathId)
  if (!start) return {constraints: [], bypass: `unknown-path:${pathId}`}
  const constraints = []
  const seen = new Set()
  let current = start
  while (current) {
    if (seen.has(current.id)) return {constraints: [], bypass: `parent-cycle:${current.id}`}
    seen.add(current.id)
    const waypointId = current.waypoint
    const body = bodies && Object.prototype.hasOwnProperty.call(bodies, waypointId)
      ? bodies[waypointId]
      : undefined
    if (typeof body !== 'string') return {constraints: [], bypass: `missing-body:${waypointId}`}
    const parsed = parseWaypoint(body)
    if (parsed.bypass) return {constraints: [], bypass: `bad-body:${waypointId}`}
    for (const hard of parsed.waypoint.hard) {
      constraints.push({
        pathId: current.id,
        waypointId,
        subject: hard.subject,
        value: hard.value,
        source: hard.source,
        resolved: false
      })
    }
    if (current.parent === null) break
    const parent = meta.paths.find(path => path.id === current.parent)
    if (!parent) return {constraints: [], bypass: `missing-parent:${current.parent}`}
    current = parent
  }
  return {constraints, bypass: null}
}

// F05: effective decisions exclude every decision named by an explicit
// supersedes reference. The surviving order is the body order.
export function effectiveDecisions(waypoint) {
  const superseded = new Set(
    waypoint.decisions.filter(decision => decision.supersedes !== null)
      .map(decision => decision.supersedes)
  )
  return waypoint.decisions.filter(decision => !superseded.has(decision.id))
}

// F06: flag contradictory unresolved constraints. Two unresolved constraints
// on the same subject with different values contradict; resolved constraints
// carry the decision and no longer contradict; equal values agree; distinct
// subjects never contradict. Returns one {subject, values} per contradiction.
export function findContradictions(constraints) {
  const bySubject = new Map()
  for (const constraint of constraints) {
    if (constraint.resolved) continue
    if (!bySubject.has(constraint.subject)) bySubject.set(constraint.subject, [])
    bySubject.get(constraint.subject).push(constraint)
  }
  const found = []
  for (const [subject, entries] of bySubject) {
    const values = [...new Set(entries.map(entry => entry.value))]
    if (values.length > 1) found.push({subject, values})
  }
  return found
}

// F06: execution is blocked while any unresolved contradiction exists. The
// reason names the first offending subject (deterministic in input order).
export function checkExecution(constraints) {
  const contradictions = findContradictions(constraints)
  if (contradictions.length > 0) {
    return {ok: false, reason: `contradiction:${contradictions[0].subject}`}
  }
  return {ok: true, reason: null}
}

// F07: validate artifact revisions against current revisions. A recorded
// revision that differs from the current one invalidates the proof (the file
// changed since the waypoint was written). An artifact with no current
// revision is unverifiable, not stale. `current` maps name -> revision.
export function checkArtifacts(waypoint, current) {
  const stale = []
  for (const artifact of waypoint.artifacts) {
    if (!current || !Object.prototype.hasOwnProperty.call(current, artifact.name)) continue
    const rev = current[artifact.name]
    if (rev !== artifact.rev) {
      stale.push({name: artifact.name, recorded: artifact.rev, current: rev})
    }
  }
  if (stale.length === 0) return {ok: true, reason: null, stale: []}
  const first = stale[0]
  return {ok: false, reason: `stale-artifact:${first.name}@${first.recorded}<${first.current}`, stale}
}

// F08: a failure fingerprint is the deterministic sha256 hex digest of
// (check id + input revision). The same failed action fingerprints the same;
// any change in check or input revision produces a new fingerprint (R3: an
// unchanged failure is not retried as a new approach).
export function failureFingerprint(failure) {
  return createHash('sha256').update(`${failure.check}@${failure.inputRev}`).digest('hex')
}

// F08: flag a failure whose fingerprint was already seen. `seen` is a set of
// fingerprints; the flag is a fact about repetition, never a retry decision.
export function isRepeatFailure(seen, failure) {
  const fingerprint = failureFingerprint(failure)
  if (seen.has(fingerprint)) {
    return {flagged: true, reason: `repeat-failure:${failure.check}@${failure.inputRev}`}
  }
  return {flagged: false, reason: null}
}

// F09: a done task requires passing evidence. Only an evidence entry with an
// exit status of 0 passes; 'unknown' is not passed (design line 25) and a
// non-zero exit is not passed. Prose (goal/next text) alone is insufficient.
// Tasks that are not done require no evidence.
export function checkDone(waypoint) {
  if (!waypoint.task || waypoint.task.status !== 'done') return {ok: true, reason: null}
  const passed = waypoint.evidence.some(entry => entry.status === 0)
  if (!passed) return {ok: false, reason: 'done-without-passing-evidence'}
  return {ok: true, reason: null}
}

// F10: render untrusted note text as bounded data. Every line carries a `| `
// prefix so note content cannot impersonate structure at column 0; the result
// is bounded by NOTE_LIMIT characters of kept content (cut at a line
// boundary) and reports the raw counts. Overflow is explicit: the result
// carries a `[cmp-truncated <n> chars]` marker with the omitted count. No
// approval is derived: the result is {text, chars, lines, limit, truncated}.
export function renderUntrusted(text) {
  if (typeof text !== 'string') {
    return {text: '', chars: 0, lines: 0, limit: NOTE_LIMIT, truncated: false}
  }
  const chars = text.length
  const lines = chars === 0 ? [] : text.split('\n')
  const truncated = chars > NOTE_LIMIT
  let kept = text
  if (truncated) {
    const cut = text.lastIndexOf('\n', NOTE_LIMIT)
    kept = cut > 0 ? text.slice(0, cut) : text.slice(0, NOTE_LIMIT)
  }
  const prefixed = kept === '' ? '' : kept.split('\n').map(line => `| ${line}`).join('\n')
  const rendered = truncated ? `${prefixed}\n[cmp-truncated ${chars - kept.length} chars]` : prefixed
  return {text: rendered, chars, lines: lines.length, limit: NOTE_LIMIT, truncated}
}