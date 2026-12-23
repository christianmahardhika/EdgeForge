// src/snapshot.mjs
// Versioned snapshot I/O for session graphs (design docs/design/cmp.md,
// data contract + turn algorithm step 3; unit cards E09-E11).
//
// Layout: <project>/.opencode/cmp/graphs/<session>-<suffix>/ containing
// CURRENT (a pointer file naming rev-<n>.md) and immutable rev-<n>.md
// snapshots. The directory suffix is the existing session convention: the
// first 16 hex characters of sha256(sessionId), computed inline in
// index.mjs/cli.mjs for sessions/session-<id>-<suffix>.md. storage.mjs has
// no suffix helper and is imported, never modified, so the same one-line
// convention is reused here (recorded decision).
//
// Every failure returns an explicit reason (R5: never silently dropped).
// Guards are the shared storage helpers: lstat-based, no symlink traversal,
// single-link requirement for files.
import {openSync, writeFileSync, fsyncSync, closeSync, renameSync, readFileSync, unlinkSync, readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {validId, dir, file} from '../storage.mjs'
import {parseMetadata, validateGraph} from './graph.mjs'

const CURRENT = 'CURRENT'
const LOCK = 'WRITER.lock'

// Acquire an exclusive writer lock. The returned token releases only the lock
// created by this call; a foreign lock is never removed.
export function acquireLock(graphDir) {
  try {
    if (!dir(graphDir, false)) return {ok: false, reason: 'missing-graph-directory'}
    const fd = openSync(join(graphDir, LOCK), 'wx', 0o600)
    writeFileSync(fd, 'writer\n')
    fsyncSync(fd)
    closeSync(fd)
    return {ok: true, reason: null, release: () => releaseLock(graphDir)}
  } catch (error) {
    return {ok: false, reason: error.code === 'EEXIST' ? 'writer-locked' : error.message}
  }
}

export function releaseLock(graphDir) {
  try { unlinkSync(join(graphDir, LOCK)); return {ok: true, reason: null} }
  catch (error) { return {ok: false, reason: error.code === 'ENOENT' ? 'lock-missing' : error.message} }
}

function currentRevision(graphDir) {
  try {
    const pointer = readFileSync(join(graphDir, CURRENT), 'utf8').trim()
    const match = /^rev-([0-9]+)\\.md$/.exec(pointer)
    return match ? Number(match[1]) : null
  } catch { return null }
}

// Sync the directory entry where the platform supports it (turn algorithm
// step 3: "sync directory where supported"). A platform that cannot flush a
// directory handle is a no-op here; the rename itself is atomic regardless.
function syncDirectory(dirPath) {
  try {
    const fd = openSync(dirPath, 'r')
    try {
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
  } catch {
    // Directory fsync unsupported: ignore.
  }
}

// The existing session suffix: sha256(id) hex, first 16 characters. This is
// the same convention index.mjs/cli.mjs compute inline for
// sessions/session-<id>-<suffix>.md.
function suffix(id) {
  return createHash('sha256').update(id).digest('hex').slice(0, 16)
}

// Build (and create, mode 0o700) the graph directory for a session:
// .opencode/cmp/graphs/<session>-<suffix>. Returns {directory} on success,
// {directory: null, bypass: reason} otherwise. Each component is validated
// through storage.dir before the next is touched: redirected (symlink/
// junction) components are rejected, not followed (design step 1).
export function graphDirectory(directory, sessionId) {
  if (!validId(sessionId)) return {directory: null, bypass: 'bad-session'}
  const opencode = join(directory, '.opencode')
  const cmp = join(opencode, 'cmp')
  const graphs = join(cmp, 'graphs')
  const path = join(graphs, `${sessionId}-${suffix(sessionId)}`)
  try {
    if (!dir(opencode, true) || !dir(cmp, true) || !dir(graphs, true) || !dir(path, true)) {
      return {directory: null, bypass: 'unsafe-directory'}
    }
  } catch (error) {
    return {directory: null, bypass: error.message}
  }
  return {directory: path, bypass: null}
}

// E09: write rev-<n>.md exclusively. The file is opened with 'wx', so an
// existing revision is never overwritten: the second write is rejected with
// `revision-exists:<n>` and the original bytes stay (recorded decision:
// rejection, not silent overwrite). The fd is fsynced before close so the
// revision is durable before CURRENT may point at it.
export function writeRevision(graphDir, rev, text) {
  if (!Number.isInteger(rev) || rev < 1) return {ok: false, reason: 'bad-revision'}
  if (typeof text !== 'string') return {ok: false, reason: 'bad-text'}
  try {
    if (!dir(graphDir, false)) return {ok: false, reason: 'missing-graph-directory'}
    const path = join(graphDir, `rev-${rev}.md`)
    const fd = openSync(path, 'wx', 0o600)
    try {
      writeFileSync(fd, text)
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    return {ok: true, reason: null}
  } catch (error) {
    if (error.code === 'EEXIST') return {ok: false, reason: `revision-exists:${rev}`}
    return {ok: false, reason: error.message}
  }
}

// Atomically replace CURRENT with a pointer to rev-<n>.md (turn algorithm
// step 3): stage the pointer beside CURRENT on the same filesystem, fsync,
// then rename over the old pointer. Crash before the move -> old pointer;
// after -> new. The target revision must already exist and be a plain
// single-link file.
export function replaceCurrent(graphDir, rev) {
  if (!Number.isInteger(rev) || rev < 1) return {ok: false, reason: 'bad-revision'}
  try {
    if (!dir(graphDir, false)) return {ok: false, reason: 'missing-graph-directory'}
    if (!file(join(graphDir, `rev-${rev}.md`))) return {ok: false, reason: `missing-revision:${rev}`}
    const current = join(graphDir, CURRENT)
    // Reject a redirected or multiply linked existing pointer; a missing one
    // is fine. storage.file throws for unsafe shapes.
    file(current)
    // Stage beside CURRENT, then atomically move it into place. A stage left
    // by a crashed run is overwritten (orphan stages are ignored, never
    // treated as state); CURRENT itself is never auto-deleted.
    const stage = join(graphDir, `CURRENT-${rev}.stage`)
    const fd = openSync(stage, 'w', 0o600)
    try {
      writeFileSync(fd, `rev-${rev}.md`)
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    renameSync(stage, current)
    syncDirectory(graphDir)
    return {ok: true, reason: null}
  } catch (error) {
    return {ok: false, reason: error.message}
  }
}

// Write, validate, and publish one revision under an expected CURRENT revision.
export function publishSnapshot(graphDir, rev, text, sessionId, expectedRevision = null) {
  const lock = acquireLock(graphDir)
  if (!lock.ok) return lock
  try {
    const actual = currentRevision(graphDir)
    if (expectedRevision !== null && actual !== expectedRevision) return {ok: false, reason: `stale-revision:${actual ?? 'none'}`}
    const written = writeRevision(graphDir, rev, text)
    if (!written.ok) return written
    const parsed = parseMetadata(text)
    if (parsed.bypass) return {ok: false, reason: `invalid-staged:${parsed.bypass}`}
    if (parsed.meta.session !== sessionId || parsed.meta.rev !== rev) return {ok: false, reason: 'invalid-staged:revision-or-session'}
    const invalid = validateGraph(parsed.meta)
    if (invalid) return {ok: false, reason: `invalid-staged:${invalid}`}
    const pointed = replaceCurrent(graphDir, rev)
    return pointed.ok ? {ok: true, reason: null} : pointed
  } finally { releaseLock(graphDir) }
}

// Return the highest verified revision without rewriting CURRENT. This is the
// recovery offer when CURRENT is corrupt or points at an invalid snapshot.
export function verifiedFallback(graphDir, sessionId) {
  try {
    const revisions = readdirSync(graphDir).map(name => /^rev-(\\d+)\\.md$/.exec(name))
      .filter(Boolean).map(match => Number(match[1])).sort((a, b) => b - a)
    for (const rev of revisions) {
      const result = readRevision(graphDir, rev, sessionId)
      if (!result.bypass) return result
    }
    return {meta: null, bypass: 'no-verified-fallback'}
  } catch (error) { return {meta: null, bypass: error.message} }
}

function readRevision(graphDir, rev, sessionId) {
  try {
    const text = readFileSync(join(graphDir, `rev-${rev}.md`), 'utf8')
    const parsed = parseMetadata(text)
    if (parsed.bypass) return {meta: null, bypass: parsed.bypass}
    if (parsed.meta.session !== sessionId || parsed.meta.rev !== rev) return {meta: null, bypass: 'revision-or-session-mismatch'}
    const reason = validateGraph(parsed.meta)
    return reason ? {meta: null, bypass: reason} : {meta: parsed.meta, text, bypass: null}
  } catch (error) { return {meta: null, bypass: error.message} }
}

// E10: read the CURRENT revision scoped to a session. Returns {meta, text}
// on success, {meta: null, bypass: reason} otherwise. Scope is decided by
// the snapshot's own session field: a CURRENT whose session differs from the
// requested session is rejected (R2). Readers validate the pointer, file
// shape, schema and graph before returning anything (design step 1); an
// invalid pointer stops here and the caller may offer the verified previous
// snapshot — nothing is auto-deleted.
export function readCurrent(graphDir, sessionId) {
  if (!validId(sessionId)) return {meta: null, bypass: 'bad-session'}
  try {
    if (!dir(graphDir, false)) return {meta: null, bypass: 'missing-graph-directory'}
    const current = join(graphDir, CURRENT)
    if (!file(current)) return {meta: null, bypass: 'missing-current'}
    const pointer = readFileSync(current, 'utf8').trim()
    const match = /^rev-([0-9]+)\.md$/.exec(pointer)
    if (!match) return {meta: null, bypass: `bad-pointer:${pointer}`}
    const rev = Number(match[1])
    const path = join(graphDir, `rev-${match[1]}.md`)
    if (!file(path)) return {meta: null, bypass: `missing-revision:${rev}`}
    const text = readFileSync(path, 'utf8')
    const parsed = parseMetadata(text)
    if (parsed.bypass) return {meta: null, bypass: parsed.bypass}
    const meta = parsed.meta
    if (meta.session !== sessionId) return {meta: null, bypass: `wrong-session:${meta.session}`}
    if (meta.rev !== rev) return {meta: null, bypass: `pointer-revision-mismatch:${meta.rev}`}
    const reason = validateGraph(meta)
    if (reason) return {meta: null, bypass: reason}
    return {meta, text, bypass: null}
  } catch (error) {
    return {meta: null, bypass: error.message}
  }
}

// E11: import a legacy flat note by EXPLICIT copy. The source file is never
// renamed, moved or rewritten: its bytes are embedded verbatim as the
// waypoint body of a single full path in a new rev-1 snapshot, CURRENT is
// pointed at it, and a round-trip check re-reads the imported snapshot and
// verifies the embedded body equals the source bytes. The source is
// re-read after the import to confirm the original bytes are unchanged.
// graphDir must already exist (build it with graphDirectory first).
export function importFlatNote(graphDir, sourcePath, sessionId) {
  if (!validId(sessionId)) return {ok: false, reason: 'bad-session'}
  try {
    if (!file(sourcePath)) return {ok: false, reason: 'bad-source'}
    const source = readFileSync(sourcePath, 'utf8')
    if (!dir(graphDir, false)) return {ok: false, reason: 'missing-graph-directory'}
    const meta = {
      schema: 1,
      session: sessionId,
      rev: 1,
      active: 'A',
      paths: [{id: 'A', title: 'Imported', parent: null, depends: [], state: 'full', lastTurn: 0, messageIds: [], waypoint: 'wA'}]
    }
    const text = '```json\n' + JSON.stringify(meta) + '\n```\n\n## wA\n\n' + source
    const written = writeRevision(graphDir, 1, text)
    if (!written.ok) return written
    const pointed = replaceCurrent(graphDir, 1)
    if (!pointed.ok) return pointed
    // Round-trip check: re-read through the scoped reader and require the
    // note bytes verbatim at the end of the imported snapshot.
    const read = readCurrent(graphDir, sessionId)
    if (read.bypass) return {ok: false, reason: `roundtrip-failed:${read.bypass}`}
    if (!read.text.endsWith(`## wA\n\n${source}`)) return {ok: false, reason: 'roundtrip-failed:body'}
    // The original must be unchanged: re-read the source and compare.
    if (readFileSync(sourcePath, 'utf8') !== source) return {ok: false, reason: 'source-changed'}
    return {ok: true, reason: null}
  } catch (error) {
    return {ok: false, reason: error.message}
  }
}