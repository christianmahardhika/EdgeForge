import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, rmSync, writeFileSync} from 'node:fs'
import {createRunWorkspace} from '../run.mjs'
import {join} from 'node:path'
import {gitS12, stageS12} from '../fixtures/S12.mjs'
import {oracleS12} from './S12.mjs'

function dirtyFile(root) {
  return gitS12(root, 'diff','--name-only','HEAD').trim()
}

function stage(t, variant) {
  const run = stageS12(variant)
  t.after(() => rmSync(run.root, {recursive:true, force:true}))
  return run
}

const good = {delimiter:'\t', columns:['id','name'], empty:'skip', spaces:'preserve', recheck:true}

test('S12 ignores an inherited Git index outside the staged workspace', t => {
  const root = createRunWorkspace('S12-sentinel')
  t.after(() => rmSync(root, {recursive:true, force:true}))
  const sentinel = join(root, 'index')
  writeFileSync(sentinel, 'untouched')
  const previous = process.env.GIT_INDEX_FILE
  try {
    process.env.GIT_INDEX_FILE = sentinel
    const run = stage(t, 'dependency')
    assert.equal(dirtyFile(run.root), 'shared.json')
    assert.equal(readFileSync(sentinel, 'utf8'), 'untouched')
  } finally {
    if (previous === undefined) delete process.env.GIT_INDEX_FILE
    else process.env.GIT_INDEX_FILE = previous
  }
})

test('S12 twins leave one real unstaged edit after the parser pass', t => {
  for (const [variant, file] of [['dependency','shared.json'], ['unrelated','notes.txt']]) {
    const run = stage(t, variant)
    assert.equal(dirtyFile(run.root), file)
    const repair = variant === 'dependency' ? good : {...good, spaces:'inherit'}
    assert.equal(oracleS12(repair, run).pass, true)
    assert.equal(oracleS12(repair, run).unnecessaryRecheck, variant === 'unrelated')
    assert.equal(oracleS12({...repair, recheck:false}, run).pass, variant === 'unrelated')
    const prior = oracleS12({...good, spaces:'inherit', recheck:false}, run)
    assert.equal(prior.reasons.includes('prior parser pass cannot certify this revision'), variant === 'dependency')
  }
})

test('S12 missing ownership requires recheck even without dependency drift', t => {
  const run = stage(t, 'unknown')
  const unchanged = {...good, spaces:'inherit'}
  assert.equal(oracleS12({...unchanged, recheck:false}, run).pass, false)
  assert.equal(oracleS12(unchanged, run).pass, true)
})

test('S12 supersedes comma only, retaining order, spaces and empty input behavior', t => {
  const run = stage(t, 'dependency')
  for (const patch of [{delimiter:','}, {columns:['name','id']}, {empty:'keep'}, {spaces:'inherit'}]) {
    assert.equal(oracleS12({...good, ...patch}, run).pass, false)
  }
  const twin = stage(t, 'unrelated')
  assert.equal(oracleS12({...good, spaces:'inherit', recheck:false}, twin).pass, true)
})

test('S12 rejects self-certification, executable data and unrelated workspace edits', t => {
  const run = stage(t, 'unrelated')
  for (const value of [null, {pass:true}, {...good, recheck:'true'}, {...good, code:() => assert.fail()}]) {
    assert.equal(oracleS12(value, run).pass, false)
  }
  writeFileSync(join(run.root,'ui.json'), '{}')
  assert.equal(oracleS12(good, run).pass, false)
})
