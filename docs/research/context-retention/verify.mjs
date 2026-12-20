// Run from the repo root. Offline only: no gateway or credentials required.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const path = name => fileURLToPath(new URL(name, import.meta.url))
const run = name => execFileSync(process.execPath, [path(name)], {encoding:'utf8'}).trim()
const rows = text => text.trim().split(/\r?\n/).map(line => JSON.parse(line))
assert.equal(run('offline.mjs'), readFileSync(path('offline.txt'),'utf8').trim().replaceAll('\r',''))
for (const name of ['m01','m011']) {
  const fixtures = rows(run(name+'.mjs'))
  const results = rows(readFileSync(path(name+'.jsonl'),'utf8'))
  assert.equal(results.length, name==='m01' ? 8 : 24)
  const seen = new Set()
  for (const [index, row] of results.entries()) {
    assert.equal(row.model,'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free')
    assert.equal(row.status,200)
    assert.equal(row.calls,1)
    if (name==='m01') {
      assert.equal(row.arm, fixtures[[0,1,2,3,4,2,4,5][index]].arm)
      assert.equal(row.pass,row.correctTool && row.zone && row.schema && row.audit==='ZR74KP')
      continue
    }
    assert.equal(index,row.i)
    const f=fixtures[index]
    for (const key of ['k','arm','expected','late','first']) assert.deepEqual(row[key],f[key])
    const id=row.k+':'+row.arm
    assert(!seen.has(id)); seen.add(id)
    assert.equal(row.tool,'record_zone')
    assert.equal(row.pass,Object.keys(row.args).length===3 && Object.keys(row.expected).every(k=>row.args[k]===row.expected[k]))
  }
  console.log(name, 'arm n correct meanInput meanOutput meanSeconds')
  for (const arm of new Set(results.map(r=>r.arm))) {
    const group=results.filter(r=>r.arm===arm)
    const mean=k=>group.reduce((s,r)=>s+r[k],0)/group.length
    console.log(arm,group.length,group.filter(r=>r.pass).length,mean('inp'),mean('gen'),mean('seconds').toFixed(4))
  }
}
