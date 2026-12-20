import test from 'node:test'
import assert from 'node:assert/strict'
import {queueH5} from '../fixtures/H5.mjs'
import {scoreH5, compareH5} from './H5.mjs'

// Independent reference: replay every stock movement in order.
function solve(queue) {
  const answers = {}
  for (const {id, after, opening, movements} of queue.tasks) {
    let stock = after ? answers[after] : opening
    for (const change of movements) stock = Math.max(0, stock + change)
    answers[id] = stock
  }
  return answers
}

for (const size of [5,20]) for (const mode of ['isolated','interleaved','dependent']) {
  test(`${size} ${mode}: matched rotation, stable inputs and valid prerequisites`, () => {
    const a = queueH5(mode,size), b = queueH5(mode,size,1)
    assert.deepEqual(a,queueH5(mode,size))
    assert.deepEqual(new Set(a.tasks),new Set(b.tasks))
    for (const queue of [a,b]) {
      const seen = new Set()
      for (const [i,task] of queue.tasks.entries()) {
        if (task.after) assert.ok(seen.has(task.after))
        if (mode === 'interleaved' && i) assert.notEqual(task.stream,queue.tasks[i-1].stream)
        assert.ok(!('answer' in task))
        seen.add(task.id)
      }
      assert.equal(seen.size,size)
      assert.equal(new Set(queue.tasks.map(t => t.stream)).size,mode === 'isolated' ? size : 2)
      assert.equal(queue.tasks.filter(t => t.after).length,mode === 'dependent' ? Math.floor(size/2) : 0)
    }
    const answers = solve(a)
    assert.deepEqual(answers,solve(b))
    const good = scoreH5(a,a.tasks.map(() => answers),answers)
    assert.equal(good.surviving,size)
    assert.equal(good.wholeChain,true)
    const empty = scoreH5(b,[],{})
    assert.equal(empty.unfinished,size)
    assert.deepEqual(compareH5(good,empty),{matched:size-size%2,earlyMinusLate:0})
  })
}

test('final recheck breaks downstream passes, not independent tasks; missing work gets no credit', () => {
  const q = queueH5('dependent',5), answers = solve(q)
  assert.deepEqual(answers,{'stock-1':6,'stock-2':17,'stock-3':9,'stock-4':23,'stock-5':12})
  const root = q.tasks[0].id
  const result = scoreH5(q,[answers,answers,answers],{...answers,[root]:'return 42'})
  assert.equal(result.assigned,5)
  assert.equal(result.surviving,1)
  assert.equal(result.broken,2)
  assert.equal(result.unfinished,2)
  assert.equal(result.wholeChain,false)
  assert.equal(scoreH5(q,[{}],{}).broken,0)
  assert.equal(scoreH5(q,[{}],{}).unfinished,4)
})

test('clamp after each movement, not just at closing', () => {
  const q = queueH5('isolated',5)
  const {id,opening,movements} = q.tasks[0]
  const shortcut = {[id]:Math.max(0,opening+movements.reduce((a,b)=>a+b))}
  assert.equal(scoreH5(q,[shortcut],shortcut).surviving,0)
})

test('compare same tasks across opposite halves only; exclude odd middle', () => {
  const early = q => scoreH5(q,[solve(q),solve(q)],solve(q))
  const a = early(queueH5('dependent',5)), b = early(queueH5('dependent',5,1))
  assert.deepEqual(compareH5(a,b),{matched:4,earlyMinusLate:1})
  assert.deepEqual(compareH5(a,a),{matched:0,earlyMinusLate:null})
  assert.throws(() => compareH5(a,early(queueH5('isolated',5))))
  assert.throws(() => compareH5(a,early(queueH5('dependent',20))))
})

test('reject unsupported workloads and extra checkpoints', () => {
  for (const size of [50,100]) assert.throws(() => queueH5('isolated',size))
  assert.throws(() => queueH5('unknown',5))
  assert.throws(() => queueH5('dependent',5,2))
  assert.throws(() => scoreH5(queueH5('isolated',5),Array(6).fill({}),{}))
})
