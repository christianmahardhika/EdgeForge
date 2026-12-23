// src/brief.mjs
// Pure evidence brief selector, classifier, and renderer (EF09A/EF09B).
// Zero I/O, zero mutation of inputs.

const isPlainObject = value => typeof value === 'object' && value !== null && !Array.isArray(value)

const hasControlOrTraversal = value =>
  /[\x00-\x1f\x7f]/.test(value) || /(^|[\\/])\.\.([\\/]|$)/.test(value)

const validProjectRoot = value =>
  typeof value === 'string' && value.trim().length > 0 && !hasControlOrTraversal(value)

const validSessionId = value =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{1,96}$/.test(value)

const validTaskId = value =>
  typeof value === 'string' && /^[A-Za-z0-9._:/-]{1,128}$/.test(value) && !hasControlOrTraversal(value)

const isSecretSource = source => {
  const idx = Math.max(source.lastIndexOf('/'), source.lastIndexOf('\\'))
  const base = (idx >= 0 ? source.slice(idx + 1) : source).toLowerCase()
  return (
    base === '.env' ||
    base.startsWith('.env.') ||
    base.endsWith('.pem') ||
    base.endsWith('.key') ||
    base === 'id_rsa' ||
    base === 'id_ed25519' ||
    base.includes('credentials') ||
    base.includes('secret')
  )
}

const isOutsideProjectRoot = (source, projectRoot) => {
  if (!source.startsWith('/')) return false
  const prefix = projectRoot.endsWith('/') ? projectRoot : `${projectRoot}/`
  return source !== projectRoot && !source.startsWith(prefix)
}

function validateItem(item, scope, {requireSource}) {
  if (!isPlainObject(item)) return 'malformed-reference'
  if (typeof item.id !== 'string' || !item.id.trim() || hasControlOrTraversal(item.id)) {
    return 'malformed-reference'
  }
  if (item.authorized === false || item.permitted === false) return 'unauthorized-source'
  if (item.linked === true || item.isSymlink === true || item.symlink === true) return 'linked-path'
  if (item.secret === true || item.containsSecret === true) return 'secret-bearing'

  if (item.projectRoot !== undefined && item.projectRoot !== scope.projectRoot) return 'cross-project'
  if (item.sessionId !== scope.sessionId) return 'cross-session'
  if (item.taskId !== scope.taskId) return 'cross-task'

  if (requireSource || 'source' in item) {
    if (typeof item.source !== 'string' || !item.source.trim()) return 'malformed-reference'
    if (hasControlOrTraversal(item.source) || /^([a-zA-Z]+:\/\/|\\\\)/.test(item.source)) {
      return 'malformed-reference'
    }
    if (isSecretSource(item.source)) return 'secret-bearing'
    if (isOutsideProjectRoot(item.source, scope.projectRoot)) return 'unauthorized-source'
  }
  return null
}

export function selectScopedReferences(input) {
  if (!isPlainObject(input)) {
    return {reason: 'invalid-input', constraints: [], evidence: [], pending: []}
  }
  if (!validProjectRoot(input.projectRoot)) {
    return {reason: 'invalid-project-root', constraints: [], evidence: [], pending: []}
  }
  if (!validSessionId(input.sessionId)) {
    return {reason: 'invalid-session-id', constraints: [], evidence: [], pending: []}
  }
  if (!validTaskId(input.taskId)) {
    return {reason: 'invalid-task-id', constraints: [], evidence: [], pending: []}
  }

  const scope = {
    projectRoot: input.projectRoot,
    sessionId: input.sessionId,
    taskId: input.taskId
  }

  const constraints = input.constraints ?? []
  const evidence = input.evidence ?? []
  const pending = input.pending ?? []

  if (!Array.isArray(constraints) || !Array.isArray(evidence) || !Array.isArray(pending)) {
    return {reason: 'malformed-reference', constraints: [], evidence: [], pending: []}
  }

  for (const item of constraints) {
    const err = validateItem(item, scope, {requireSource: false})
    if (err) return {reason: err, constraints: [], evidence: [], pending: []}
  }
  for (const item of evidence) {
    const err = validateItem(item, scope, {requireSource: true})
    if (err) return {reason: err, constraints: [], evidence: [], pending: []}
  }
  for (const item of pending) {
    const err = validateItem(item, scope, {requireSource: false})
    if (err) return {reason: err, constraints: [], evidence: [], pending: []}
  }

  return {
    reason: null,
    constraints: constraints.slice(),
    evidence: evidence.slice(),
    pending: pending.slice()
  }
}

function readCurrentFingerprint(fpMap, path) {
  if (!fpMap || !Object.prototype.hasOwnProperty.call(fpMap, path)) {
    return {present: false, available: true, fingerprint: undefined, dirty: false}
  }
  const entry = fpMap[path]
  if (entry === null || entry === undefined) {
    return {present: true, available: false, fingerprint: null, dirty: false}
  }
  if (typeof entry === 'string') {
    return {present: true, available: true, fingerprint: entry, dirty: false}
  }
  if (isPlainObject(entry)) {
    return {
      present: true,
      available: entry.available !== false && entry.fingerprint !== null && entry.fingerprint !== undefined,
      fingerprint: entry.fingerprint ?? null,
      dirty: entry.dirty === true
    }
  }
  return {present: true, available: false, fingerprint: null, dirty: false}
}

function normalizeResult(item) {
  if (item.passed === false || item.result === 'fail' || item.result === 'failed' || item.status === 'failed') {
    return 'fail'
  }
  if (item.passed === true || item.result === 'pass' || item.result === 'passed') {
    return 'pass'
  }
  return null
}

function isFailedItem(item) {
  if (normalizeResult(item) === 'fail') return true
  if (item.recheckResult === 'fail' || item.recheckResult === 'failed') return true
  if (isPlainObject(item.recheck) && (item.recheck.passed === false || item.recheck.result === 'fail' || item.recheck.result === 'failed')) {
    return true
  }
  return false
}

function isRecheckRelation(later, earlier) {
  if (later.supersedes && later.supersedes === earlier.id) return true
  if (later.isRecheck === true && later.source === earlier.source) {
    if (!later.factKey || !earlier.factKey || later.factKey === earlier.factKey) return true
  }
  return false
}

function itemsConflict(a, b) {
  if (isRecheckRelation(a, b) || isRecheckRelation(b, a)) return false
  const sameFactKey = typeof a.factKey === 'string' && a.factKey.length > 0 && a.factKey === b.factKey
  const sameSubject = a.source === b.source && typeof a.subject === 'string' && a.subject.length > 0 && a.subject === b.subject
  if (!sameFactKey && !sameSubject) return false

  const resA = normalizeResult(a)
  const resB = normalizeResult(b)
  if (resA && resB && resA !== resB) return true
  if (a.revision && b.revision && a.revision === b.revision && a.fingerprint && b.fingerprint && a.fingerprint !== b.fingerprint) {
    return true
  }
  if (a.claim !== undefined && b.claim !== undefined && a.claim !== b.claim) return true
  return false
}

function classifySingleItem(item, context) {
  const {revision, dirtySet, fpMap, conflictedIds, supersededByFailedIds} = context

  if (item.conflict === true || item.conflicting === true || conflictedIds.has(item.id)) {
    return {classification: 'unknown', classificationReason: 'conflicting-facts', isCurrentSuccess: false}
  }
  if (isFailedItem(item)) {
    const isRecheck = item.isRecheck === true || item.recheckResult === 'fail' || item.recheckResult === 'failed' ||
      (isPlainObject(item.recheck) && (item.recheck.passed === false || item.recheck.result === 'fail' || item.recheck.result === 'failed'))
    return {
      classification: 'failed',
      classificationReason: isRecheck ? 'recheck-failed' : 'check-failed',
      isCurrentSuccess: false
    }
  }
  if (supersededByFailedIds.has(item.id)) {
    return {classification: 'stale', classificationReason: 'superseded-by-failed-recheck', isCurrentSuccess: false}
  }
  if (item.trusted === false || item.untrusted === true || item.fromNote === true || item.sourceType === 'note') {
    return {classification: 'unknown', classificationReason: 'untrusted-observation', isCurrentSuccess: false}
  }
  if (item.scopeUnknown === true || item.unknownScope === true || item.ownerUnknown === true) {
    return {classification: 'unknown', classificationReason: 'unknown-scope', isCurrentSuccess: false}
  }

  let scopePaths = []
  if ('dependencyScope' in item) {
    if (!Array.isArray(item.dependencyScope) || item.dependencyScope.length === 0 ||
        item.dependencyScope.some(dep => typeof dep !== 'string' || !dep.trim())) {
      return {classification: 'unknown', classificationReason: 'unknown-scope', isCurrentSuccess: false}
    }
    scopePaths = item.dependencyScope
  }

  if (item.sourceAvailable === false || item.available === false || item.unavailable === true || item.missingSource === true) {
    return {classification: 'unknown', classificationReason: 'unavailable-source', isCurrentSuccess: false}
  }

  const allPaths = [item.source, ...scopePaths]
  for (const path of allPaths) {
    const cur = readCurrentFingerprint(fpMap, path)
    if (cur.present && !cur.available) {
      return {classification: 'unknown', classificationReason: 'unavailable-source', isCurrentSuccess: false}
    }
  }

  if (item.dirty === true) {
    return {classification: 'stale', classificationReason: 'dirty-edit', isCurrentSuccess: false}
  }
  for (const path of allPaths) {
    if (dirtySet.has(path) || readCurrentFingerprint(fpMap, path).dirty) {
      return {classification: 'stale', classificationReason: 'dirty-edit', isCurrentSuccess: false}
    }
  }

  if (item.status === 'unknown' || item.result === 'unknown') {
    return {classification: 'unknown', classificationReason: 'unknown-status', isCurrentSuccess: false}
  }
  if (item.status === 'stale') {
    return {classification: 'stale', classificationReason: 'marked-stale', isCurrentSuccess: false}
  }

  if (fpMap) {
    const srcCur = readCurrentFingerprint(fpMap, item.source)
    if (srcCur.present) {
      if (!item.fingerprint) {
        return {classification: 'unknown', classificationReason: 'missing-fingerprint', isCurrentSuccess: false}
      }
      if (srcCur.fingerprint !== item.fingerprint) {
        return {classification: 'stale', classificationReason: 'fingerprint-changed', isCurrentSuccess: false}
      }
    }
    if (scopePaths.length > 0 && isPlainObject(item.dependencyFingerprints)) {
      for (const dep of scopePaths) {
        const depCur = readCurrentFingerprint(fpMap, dep)
        if (depCur.present && depCur.available) {
          if (!Object.prototype.hasOwnProperty.call(item.dependencyFingerprints, dep)) {
            return {classification: 'unknown', classificationReason: 'missing-fingerprint', isCurrentSuccess: false}
          }
          if (item.dependencyFingerprints[dep] !== depCur.fingerprint) {
            return {classification: 'stale', classificationReason: 'fingerprint-changed', isCurrentSuccess: false}
          }
        }
      }
    }
  }

  if (typeof revision === 'string' && revision.length > 0) {
    if (typeof item.revision !== 'string' || !item.revision) {
      return {classification: 'unknown', classificationReason: 'missing-revision', isCurrentSuccess: false}
    }
    if (item.revision !== revision) {
      return {classification: 'stale', classificationReason: 'revision-changed', isCurrentSuccess: false}
    }
  }

  return {classification: 'current', classificationReason: 'verified-unchanged', isCurrentSuccess: true}
}

export function classifyEvidence(input) {
  const selected = selectScopedReferences(input)
  if (selected.reason) {
    return {reason: selected.reason, items: []}
  }

  const dirtySet = new Set(
    Array.isArray(input.dirtyFiles)
      ? input.dirtyFiles
      : (input.dirtyFiles instanceof Set ? input.dirtyFiles : [])
  )
  const fpMap = isPlainObject(input.currentFingerprints)
    ? input.currentFingerprints
    : (isPlainObject(input.fingerprints) ? input.fingerprints : null)

  const conflictedIds = new Set()
  const supersededByFailedIds = new Set()
  const evList = selected.evidence

  for (let i = 0; i < evList.length; i += 1) {
    for (let j = i + 1; j < evList.length; j += 1) {
      if (itemsConflict(evList[i], evList[j])) {
        conflictedIds.add(evList[i].id)
        conflictedIds.add(evList[j].id)
      }
      if (isFailedItem(evList[j]) && isRecheckRelation(evList[j], evList[i])) {
        supersededByFailedIds.add(evList[i].id)
      }
      if (isFailedItem(evList[i]) && isRecheckRelation(evList[i], evList[j])) {
        supersededByFailedIds.add(evList[j].id)
      }
    }
  }

  const context = {
    revision: input.revision,
    dirtySet,
    fpMap,
    conflictedIds,
    supersededByFailedIds
  }

  return {
    reason: null,
    items: evList.map(item => ({
      ...item,
      ...classifySingleItem(item, context)
    }))
  }
}

const MAX_BRIEF_CHARS = 1200

const normalizeText = value => String(value ?? '').trim().replace(/\s+/g, ' ')

const isMandatoryItem = item => item.mandatory === true || item.required === true

function formatConstraintLine(c) {
  const text = normalizeText(c.text ?? c.id)
  return `Constraint: ${text}${c.source ? ` [${c.source}]` : ''}`
}

function formatEvidenceLine(ev) {
  const summary = normalizeText(ev.summary ?? ev.id)
  if (ev.classification === 'current') {
    return `Evidence (current): ${summary} [${ev.source}]`
  }
  if (ev.classification === 'failed') {
    return `Evidence (failed - recheck failed): ${summary} [${ev.source}]`
  }
  if (ev.classification === 'stale') {
    return `Evidence (stale - recheck required): ${summary} [${ev.source}]`
  }
  return `Evidence (unknown - recheck required): ${summary} [${ev.source}]`
}

function formatPendingLine(p) {
  const text = normalizeText(p.text ?? p.id)
  return `Pending: ${text}${p.source ? ` [${p.source}]` : ''}`
}

function selectActiveConstraints(constraints) {
  const supersededIds = new Set()
  for (const c of constraints) {
    if (typeof c.supersedes === 'string' && c.supersedes) supersededIds.add(c.supersedes)
    if (c.supersededBy) supersededIds.add(c.id)
  }
  const seenIds = new Set()
  const seenFacts = new Set()
  const active = []
  for (const c of constraints) {
    if (
      c.active === false ||
      c.relevant === false ||
      c.superseded === true ||
      c.status === 'superseded' ||
      c.status === 'inactive' ||
      supersededIds.has(c.id)
    ) {
      continue
    }
    const factKey = `${normalizeText(c.text ?? c.id)}::${c.source ?? ''}`
    if (seenIds.has(c.id) || seenFacts.has(factKey)) continue
    seenIds.add(c.id)
    seenFacts.add(factKey)
    active.push(c)
  }
  return active
}

function evidencePriority(ev) {
  if (ev.classificationReason === 'conflicting-facts') return 0
  if (ev.classification === 'failed') return 1
  if (ev.classification === 'stale' || ev.classification === 'unknown') return 2
  return 3
}

function selectUniquePrioritizedEvidence(items) {
  const seenIds = new Set()
  const seenFacts = new Set()
  const unique = []
  for (const ev of items) {
    const factKey = `${ev.classification}::${ev.classificationReason}::${normalizeText(ev.summary ?? ev.id)}::${ev.source}`
    if (seenIds.has(ev.id) || seenFacts.has(factKey)) continue
    seenIds.add(ev.id)
    seenFacts.add(factKey)
    unique.push(ev)
  }
  return unique.sort((a, b) => evidencePriority(a) - evidencePriority(b))
}

function selectSinglePending(pending) {
  const seenIds = new Set()
  const seenFacts = new Set()
  const unresolved = []
  for (const p of pending) {
    if (
      p.resolved === true ||
      p.completed === true ||
      p.active === false ||
      p.status === 'resolved' ||
      p.status === 'done'
    ) {
      continue
    }
    const factKey = `${normalizeText(p.text ?? p.id)}::${p.source ?? ''}`
    if (seenIds.has(p.id) || seenFacts.has(factKey)) continue
    seenIds.add(p.id)
    seenFacts.add(factKey)
    unresolved.push(p)
  }
  if (unresolved.length === 0) return null
  const mandatory = unresolved.find(isMandatoryItem)
  return mandatory ?? unresolved[0]
}

export function buildBrief(input) {
  const selected = selectScopedReferences(input)
  if (selected.reason) {
    return {text: null, reason: selected.reason, usedRefs: []}
  }

  if (input.budget !== undefined) {
    if (typeof input.budget !== 'number' || !Number.isFinite(input.budget) || input.budget <= 0) {
      return {text: null, reason: 'invalid-budget', usedRefs: []}
    }
  }
  const maxChars = Math.min(MAX_BRIEF_CHARS, Math.floor(input.budget ?? MAX_BRIEF_CHARS))

  const headerLine = `Task: ${input.taskId}`
  if (headerLine.length > maxChars) {
    return {text: null, reason: 'mandatory-overflow', usedRefs: []}
  }

  const classified = classifyEvidence(input)
  const activeConstraints = selectActiveConstraints(selected.constraints)
  const orderedEvidence = selectUniquePrioritizedEvidence(classified.items)
  const singlePending = selectSinglePending(selected.pending)

  const candidates = [
    ...activeConstraints.map(item => ({section: 'constraint', item, line: formatConstraintLine(item), mandatory: isMandatoryItem(item)})),
    ...orderedEvidence.map(item => ({section: 'evidence', item, line: formatEvidenceLine(item), mandatory: isMandatoryItem(item)})),
    ...(singlePending ? [{section: 'pending', item: singlePending, line: formatPendingLine(singlePending), mandatory: isMandatoryItem(singlePending)}] : [])
  ]

  let usedChars = headerLine.length
  const chosen = new Set()

  for (const entry of candidates) {
    if (!entry.mandatory) continue
    const needed = 1 + entry.line.length
    if (usedChars + needed > maxChars) {
      return {text: null, reason: 'mandatory-overflow', usedRefs: []}
    }
    usedChars += needed
    chosen.add(entry)
  }

  for (const entry of candidates) {
    if (entry.mandatory) continue
    const needed = 1 + entry.line.length
    if (usedChars + needed <= maxChars) {
      usedChars += needed
      chosen.add(entry)
    }
  }

  if (candidates.length > 0 && chosen.size === 0) {
    return {text: null, reason: 'mandatory-overflow', usedRefs: []}
  }

  const lines = [headerLine]
  const usedRefs = []
  for (const entry of candidates) {
    if (!chosen.has(entry)) continue
    lines.push(entry.line)
    if (entry.section === 'evidence') {
      usedRefs.push(entry.item.id)
    }
  }

  return {
    text: lines.join('\n'),
    reason: null,
    usedRefs
  }
}
