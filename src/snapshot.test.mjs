// src/snapshot.test.mjs
// Unit cards E09-E11 for versioned snapshot I/O (design docs/design/cmp.md).
// Synthetic fixtures only: mkdtemp stores, explicit string markers.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {graphDirectory, writeRevision, replaceCurrent, readCurrent, importFlatNote} from './snapshot.mjs'

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'cmp-graph-'))
  t.after(() => rmSync(cwd, {recursive: true, force: true}))
  return {cwd}
}

// A valid schema-1 snapshot: one full path, fenced metadata block, waypoint
// body. rev matches the pointer number the tests install.
function snapshotText(session = 'ses_A', rev = 1) {
  const meta = {
    schema: 1,
    session,
    rev,
    active: 'A',
    paths: [{id: 'A', title: 'Export', parent: null, depends: [], state: 'full', lastTurn: 2, messageIds: ['m1'], waypoint: 'wA'}]
  }
  return '```json\n' + JSON.stringify(meta) + '\n```\n\n## wA\n\nBody for ' + session + ' at revision ' + rev + '.\n'
}

// --- E09: exclusive first write, never overwrite ---

test('E09 writes the first revision and never overwrites an existing one', t => {
  const {cwd} = fixture(t)
  const built = graphDirectory(cwd, 'ses_A')
  assert.equal(built.bypass, null)
  const first = snapshotText('ses_A', 1)
  const written = writeRevision(built.directory, 1, first)
  assert.equal(written.ok, true, written.reason)
  assert.equal(readFileSync(join(built.directory, 'rev-1.md'), 'utf8'), first)
  // A second write to the same revision is rejected; the original bytes stay.
  const again = writeRevision(built.directory, 1, 'different bytes')
  assert.equal(again.ok, false)
  assert.equal(again.reason, 'revision-exists:1')
  assert.equal(readFileSync(join(built.directory, 'rev-1.md'), 'utf8'), first)
  // A different revision still writes.
  const next = writeRevision(built.directory, 2, snapshotText('ses_A', 2))
  assert.equal(next.ok, true, next.reason)
  assert.equal(readFileSync(join(built.directory, 'rev-2.md'), 'utf8'), snapshotText('ses_A', 2))
})

test('E09 rejects bad revision numbers and non-string bodies', t => {
  const {cwd} = fixture(t)
  const built = graphDirectory(cwd, 'ses_A')
  assert.equal(built.bypass, null)
  assert.equal(writeRevision(built.directory, 0, 'x').reason, 'bad-revision')
  assert.equal(writeRevision(built.directory, 1.5, 'x').reason, 'bad-revision')
  assert.equal(writeRevision(built.directory, '1', 'x').reason, 'bad-revision')
  assert.equal(writeRevision(built.directory, 1, 42).reason, 'bad-text')
  assert.equal(writeRevision(join(cwd, 'nope'), 1, 'x').reason, 'missing-graph-directory')
})

// --- E10: scoped CURRENT read ---

test('E10 reads the CURRENT revision scoped to its session', t => {
  const {cwd} = fixture(t)
  const built = graphDirectory(cwd, 'ses_A')
  assert.equal(built.bypass, null)
  assert.equal(writeRevision(built.directory, 1, snapshotText('ses_A', 1)).ok, true)
  assert.equal(replaceCurrent(built.directory, 1).ok, true)
  const read = readCurrent(built.directory, 'ses_A')
  assert.equal(read.bypass, null, read.bypass)
  assert.equal(read.meta.session, 'ses_A')
  assert.equal(read.meta.rev, 1)
  assert.equal(read.text, snapshotText('ses_A', 1))
})

test('E10 rejects a wrong session with a reason', t => {
  const {cwd} = fixture(t)
  const built = graphDirectory(cwd, 'ses_A')
  assert.equal(built.bypass, null)
  assert.equal(writeRevision(built.directory, 1, snapshotText('ses_A', 1)).ok, true)
  assert.equal(replaceCurrent(built.directory, 1).ok, true)
  assert.equal(readCurrent(built.directory, 'ses_B').bypass, 'wrong-session:ses_A')
  assert.equal(readCurrent(built.directory, '../escape').bypass, 'bad-session')
})

test('E10 rejects missing, invalid and dangling pointers with reasons', t => {
  const {cwd} = fixture(t)
  const built = graphDirectory(cwd, 'ses_A')
  assert.equal(built.bypass, null)
  // No CURRENT at all.
  assert.equal(readCurrent(built.directory, 'ses_A').bypass, 'missing-current')
  // Invalid pointer text.
  writeRevision(built.directory, 1, snapshotText('ses_A', 1))
  writeFileSync(join(built.directory, 'CURRENT'), 'nope')
  assert.equal(readCurrent(built.directory, 'ses_A').bypass, 'bad-pointer:nope')
  // Pointer naming a revision that was never written.
  writeFileSync(join(built.directory, 'CURRENT'), 'rev-2.md')
  assert.equal(readCurrent(built.directory, 'ses_A').bypass, 'missing-revision:2')
})

test('E10 rejects a snapshot whose metadata disagrees with the pointer', t => {
  const {cwd} = fixture(t)
  const built = graphDirectory(cwd, 'ses_A')
  assert.equal(built.bypass, null)
  // rev-2.md exists but its metadata declares rev 1.
  writeRevision(built.directory, 2, snapshotText('ses_A', 1))
  writeFileSync(join(built.directory, 'CURRENT'), 'rev-2.md')
  assert.equal(readCurrent(built.directory, 'ses_A').bypass, 'pointer-revision-mismatch:1')
  // Schema 2 metadata inside a valid pointer is rejected by the parser.
  writeRevision(built.directory, 3, '```json\n' + JSON.stringify({...JSON.parse(snapshotText('ses_A', 3).match(/```json\n([\s\S]*?)\n```/)[1]), schema: 2}) + '\n```\n')
  writeFileSync(join(built.directory, 'CURRENT'), 'rev-3.md')
  assert.equal(readCurrent(built.directory, 'ses_A').bypass, 'unknown-schema:2')
})

// --- E11: explicit flat-note import ---

test('E11 copies a flat note on explicit import; original bytes unchanged', t => {
  const {cwd} = fixture(t)
  const notePath = join(cwd, 'legacy-note.md')
  const note = '# Goal\n\nShip the export.\n\n## CMP Checkpoint\n\nKeep decisions.\n'
  writeFileSync(notePath, note)
  const built = graphDirectory(cwd, 'ses_A')
  assert.equal(built.bypass, null)
  const result = importFlatNote(built.directory, notePath, 'ses_A')
  assert.equal(result.ok, true, result.reason)
  // The original file is untouched: same bytes after import.
  assert.equal(readFileSync(notePath, 'utf8'), note)
  // Round-trip check: the imported snapshot carries the note bytes verbatim
  // and reads back scoped to the session.
  const read = readCurrent(built.directory, 'ses_A')
  assert.equal(read.bypass, null, read.bypass)
  assert.equal(read.meta.session, 'ses_A')
  assert.ok(read.text.endsWith(`## wA\n\n${note}`))
})

test('E11 rejects missing, unsafe and conflicting import sources', t => {
  const {cwd} = fixture(t)
  const built = graphDirectory(cwd, 'ses_A')
  assert.equal(built.bypass, null)
  assert.equal(importFlatNote(built.directory, join(cwd, 'missing.md'), 'ses_A').reason, 'bad-source')
  // A directory source is unsafe.
  const dirSource = join(cwd, 'dir-source')
  mkdirSync(dirSource)
  assert.equal(importFlatNote(built.directory, dirSource, 'ses_A').ok, false)
  // An existing first revision is never overwritten by the import.
  const notePath = join(cwd, 'legacy-note.md')
  writeFileSync(notePath, '# Goal\n\nOriginal.\n')
  assert.equal(writeRevision(built.directory, 1, 'pre-existing').ok, true)
  const conflict = importFlatNote(built.directory, notePath, 'ses_A')
  assert.equal(conflict.ok, false)
  assert.equal(conflict.reason, 'revision-exists:1')
  assert.equal(readFileSync(join(built.directory, 'rev-1.md'), 'utf8'), 'pre-existing')
  // A bad session id is rejected before any write.
  assert.equal(importFlatNote(built.directory, notePath, '../escape').reason, 'bad-session')
})