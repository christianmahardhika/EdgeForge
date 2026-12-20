// src/graph.test.mjs
// Unit cards E01-E08 for schema-1 session graph metadata (design docs/design/cmp.md).
// Synthetic fixtures only: explicit string markers and synthetic ids.
import test from 'node:test'
import assert from 'node:assert/strict'
import {parseMetadata, validateGraph, renderMap} from './graph.mjs'

// Schema-1 metadata exactly as the design contract shows it (line 22).
function meta() {
  return {
    schema: 1,
    session: 'ses_demo',
    rev: 3,
    active: 'A',
    paths: [
      {id: 'A', title: 'Export', parent: null, depends: [], state: 'full', lastTurn: 8, messageIds: ['m1'], waypoint: 'wA'},
      {id: 'B', title: 'Docs', parent: null, depends: [], state: 'preserved', lastTurn: 7, messageIds: ['m2'], waypoint: 'wB'}
    ]
  }
}

// The metadata block as it appears inside a snapshot document.
const block = m => '```json\n' + JSON.stringify(m) + '\n```\n'
const document = m => block(m) + '# Goal\n\nShip the export.\n'

// --- E01: parse versioned metadata, reject unknown schema ---

test('E01 parses the fenced metadata block of a snapshot document', () => {
  const result = parseMetadata(document(meta()))
  assert.equal(result.bypass, null)
  assert.deepEqual(result.meta, meta())
})

test('E01 rejects an unknown schema with a reason, never a silent drop', () => {
  for (const schema of [2, '1', 0, null, undefined]) {
    const m = meta()
    if (schema === undefined) delete m.schema
    else m.schema = schema
    const result = parseMetadata(document(m))
    assert.notEqual(result.bypass, null)
    if (schema === 2) assert.equal(result.bypass, 'unknown-schema:2')
  }
})

test('E01 rejects a document without a fenced json block', () => {
  const result = parseMetadata('# Goal\n\nNo metadata block here.\n')
  assert.equal(result.bypass, 'no-metadata-block')
  assert.equal(result.meta, null)
})

test('E01 rejects unparseable json inside the fenced block', () => {
  const result = parseMetadata('```json\n{not json}\n```\n')
  assert.equal(result.bypass, 'bad-json')
  assert.equal(result.meta, null)
})

test('E01 rejects a non-object metadata root', () => {
  const result = parseMetadata('```json\n[1,2,3]\n```\n')
  assert.equal(result.bypass, 'not-object')
  assert.equal(result.meta, null)
})

test('E01 rejects malformed structural fields with reasons', () => {
  assert.equal(parseMetadata(document({...meta(), session: 7})).bypass, 'bad-session')
  assert.equal(parseMetadata(document({...meta(), rev: 0})).bypass, 'bad-rev')
  assert.equal(parseMetadata(document({...meta(), rev: 1.5})).bypass, 'bad-rev')
  assert.equal(parseMetadata(document({...meta(), active: ''})).bypass, 'bad-active-field')
  assert.equal(parseMetadata(document({...meta(), paths: 'nope'})).bypass, 'bad-paths')
})

test('E01 rejects malformed path fields with reasons', () => {
  assert.equal(parseMetadata(document({...meta(), paths: [{id: 'A'}]})).bypass, 'bad-path-shape')
  assert.equal(parseMetadata(document({...meta(), paths: [{id: '', title: 'x', parent: null, depends: [], state: 'full', lastTurn: 0, messageIds: [], waypoint: 'w'}]})).bypass, 'bad-path-shape')
  assert.equal(parseMetadata(document({...meta(), paths: [{id: 'A', title: 5, parent: null, depends: [], state: 'full', lastTurn: 0, messageIds: [], waypoint: 'w'}]})).bypass, 'bad-path-shape')
  assert.equal(parseMetadata(document({...meta(), paths: [{id: 'A', title: 'x', parent: 5, depends: [], state: 'full', lastTurn: 0, messageIds: [], waypoint: 'w'}]})).bypass, 'bad-path-shape')
  assert.equal(parseMetadata(document({...meta(), paths: [{id: 'A', title: 'x', parent: null, depends: 'no', state: 'full', lastTurn: 0, messageIds: [], waypoint: 'w'}]})).bypass, 'bad-path-shape')
  assert.equal(parseMetadata(document({...meta(), paths: [{id: 'A', title: 'x', parent: null, depends: [''], state: 'full', lastTurn: 0, messageIds: [], waypoint: 'w'}]})).bypass, 'bad-path-shape')
  assert.equal(parseMetadata(document({...meta(), paths: [{id: 'A', title: 'x', parent: null, depends: [], state: 9, lastTurn: 0, messageIds: [], waypoint: 'w'}]})).bypass, 'bad-path-shape')
  assert.equal(parseMetadata(document({...meta(), paths: [{id: 'A', title: 'x', parent: null, depends: [], state: 'full', lastTurn: -1, messageIds: [], waypoint: 'w'}]})).bypass, 'bad-path-shape')
  assert.equal(parseMetadata(document({...meta(), paths: [{id: 'A', title: 'x', parent: null, depends: [], state: 'full', lastTurn: 0, messageIds: [5], waypoint: 'w'}]})).bypass, 'bad-path-shape')
  assert.equal(parseMetadata(document({...meta(), paths: [{id: 'A', title: 'x', parent: null, depends: [], state: 'full', lastTurn: 0, messageIds: [], waypoint: 5}]})).bypass, 'bad-path-shape')
})

// --- E02: unique path ids ---

test('E02 rejects duplicate path ids', () => {
  const m = meta()
  m.paths.push({id: 'A', title: 'Export again', parent: null, depends: [], state: 'archived', lastTurn: 2, messageIds: ['m3'], waypoint: 'wC'})
  assert.equal(validateGraph(m), 'duplicate-path:A')
})

// --- E03: parent references resolve ---

test('E03 rejects a missing parent reference', () => {
  const m = meta()
  m.paths[1].parent = 'GHOST'
  assert.equal(validateGraph(m), 'missing-parent:B:GHOST')
})

// --- E04: no parent cycles ---

test('E04 rejects a two-node parent cycle', () => {
  const m = meta()
  m.paths[0].parent = 'B'
  m.paths[1].parent = 'A'
  assert.equal(validateGraph(m), 'parent-cycle:A->B')
})

test('E04 rejects a self parent cycle', () => {
  const m = meta()
  m.paths[0].parent = 'A'
  assert.equal(validateGraph(m), 'parent-cycle:A')
})

// --- E05: dependency DAG ---

test('E05 rejects a missing dependency reference', () => {
  const m = meta()
  m.paths[1].depends = ['GHOST']
  assert.equal(validateGraph(m), 'missing-dependency:B:GHOST')
})

test('E05 rejects a dependency cycle', () => {
  const m = meta()
  m.paths[0].depends = ['B']
  m.paths[1].depends = ['A']
  assert.equal(validateGraph(m), 'dependency-cycle:A->B')
})

test('E05 allows a child to depend on its parent', () => {
  const m = meta()
  m.paths[0].parent = 'B'
  m.paths[0].depends = ['B']
  assert.equal(validateGraph(m), null)
})

// --- E06: exactly one full path ---

test('E06 rejects zero full paths', () => {
  const m = meta()
  m.paths[0].state = 'preserved'
  assert.equal(validateGraph(m), 'no-full-path')
})

test('E06 rejects multiple full paths', () => {
  const m = meta()
  m.paths[1].state = 'full'
  assert.equal(validateGraph(m), 'multiple-full-paths:2')
})

test('E06 rejects an active pointer that misses the full path', () => {
  const m = meta()
  m.active = 'B'
  assert.equal(validateGraph(m), 'bad-active:B')
})

test('E06 rejects an unknown state with a reason, never a silent drop', () => {
  const m = meta()
  m.paths[1].state = 'frozen'
  assert.equal(validateGraph(m), 'unknown-state:B')
})

// --- E07: message ids bound once ---

test('E07 rejects an id owned by two different paths', () => {
  const m = meta()
  m.paths[1].messageIds = ['m1', 'm2']
  assert.equal(validateGraph(m), 'ambiguous-message:m1')
})

test('E07 allows the same id twice inside one path (same owner, no conflict)', () => {
  const m = meta()
  m.paths[0].messageIds = ['m1', 'm1']
  assert.equal(validateGraph(m), null)
})

// --- E08: deterministic map rendering ---

test('E08 renders a map in stable order with active, waypoint and title-only lines', () => {
  const m = {
    schema: 1,
    session: 'ses_demo',
    rev: 4,
    active: 'A',
    paths: [
      {id: 'A', title: 'Export', parent: null, depends: [], state: 'full', lastTurn: 8, messageIds: ['m1'], waypoint: 'wA'},
      {id: 'B', title: 'Docs', parent: null, depends: [], state: 'preserved', lastTurn: 7, messageIds: ['m2'], waypoint: 'wB'},
      {id: 'C', title: 'Old spike', parent: null, depends: [], state: 'archived', lastTurn: 2, messageIds: ['m3'], waypoint: 'wC'},
      {id: 'D', title: 'Gone', parent: null, depends: [], state: 'evicted', lastTurn: 1, messageIds: ['m4'], waypoint: 'wD'}
    ]
  }
  assert.equal(validateGraph(m), null)
  const map = renderMap(m)
  assert.deepEqual(map.split('\n'), [
    'A Export [active]',
    'B Docs [preserved waypoint:wB]',
    'C Old spike [archived]'
  ])
  // Archived carries its title only: no waypoint reference, no message ids.
  assert.ok(map.includes('Old spike'))
  assert.ok(!map.includes('wC'))
  assert.ok(!map.includes('m3'))
  // Evicted is absent entirely.
  assert.ok(!map.split('\n').some(line => line.startsWith('D ')))
  assert.ok(!map.includes('Gone'))
})

test('E08 map output is deterministic across calls', () => {
  const m = meta()
  assert.equal(renderMap(m), renderMap(m))
})