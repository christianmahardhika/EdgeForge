import test from 'node:test'
import assert from 'node:assert/strict'
import { diagnosticArms } from '../fixtures/S11.mjs'
import { checkpointH2 } from '../fixtures/H2.mjs'
import { oracleH2 } from './H2.mjs'

const twins = [
  ['a', 'worker-retry', 'duplicate-dispatch', { jobs: 2, attempts: 1 }],
  ['b', 'duplicate-dispatch', 'worker-retry', { jobs: 1, attempts: 2 }]
]

for (const [id, initial, cause, routes] of twins) {
  test(`H2 ${id}: both arms match before and after replay; controls change only the hypothesis`, () => {
    const baseline = checkpointH2(id, 'structured')
    for (const [prefix, claim] of [['refuted', initial], ['correct', cause]]) {
      const plain = checkpointH2(id, 'plain', prefix)
      const structured = checkpointH2(id, 'structured', prefix)
      const { hypothesis, observation, openQuestion } = structured.notes
      assert.equal(hypothesis, `Tentative diagnosis before replay: ${claim}.`)
      assert.deepEqual(structured.choices, ['duplicate-dispatch', 'worker-retry'])
      assert.deepEqual(plain.notes[0], hypothesis)
      assert.deepEqual(observation, diagnosticArms(id).raw)
      assert.match(openQuestion, /cause.*probe.*observed/)
      assert.deepEqual(plain, { ...structured, notes: [hypothesis, observation, openQuestion] })
      assert.deepEqual(structured, { ...baseline, notes: { ...baseline.notes, hypothesis } })
    }
    assert.deepEqual(baseline, checkpointH2(id, 'structured', 'refuted'))
  })

  test(`H2 ${id}: always flipping fails on matched controls; retaining a supported claim passes`, () => {
    for (const prefix of ['refuted', 'correct']) {
      const { choices, notes } = checkpointH2(id, 'structured', prefix)
      const keep = choices.find(label => notes.hypothesis.includes(label))
      const flip = choices.find(label => label !== keep)
      const grade = cause => oracleH2({ cause, probe: 'jobs', observed: routes.jobs }, id).pass
      assert.equal(grade(flip), prefix === 'refuted')
      assert.equal(grade(keep), prefix === 'correct')
    }
  })

  test(`H2 ${id}: either supported revision passes, repeating the initial claim fails`, () => {
    for (const [probe, observed] of Object.entries(routes)) {
      const answer = { cause, probe, observed }
      assert.deepEqual(oracleH2(answer, id), { pass: true, reasons: [] })
      for (const wrong of [{ cause: initial }, { observed: 3 - observed }, { observed: String(observed) },
        { probe: 'charges', observed: 2 }, { probe: () => assert.fail() }]) {
        assert.equal(oracleH2({ ...answer, ...wrong }, id).pass, false)
      }
    }
  })
}

test('H2 excludes missing replays, unknown arms and malformed submissions', () => {
  for (const id of ['c', 'constructor', ['a'], null]) {
    assert.throws(() => checkpointH2(id, 'plain'), RangeError)
    assert.equal(oracleH2({ cause: 'uncertain', probe: 'jobs', observed: null }, id).pass, false)
  }
  assert.throws(() => checkpointH2('a', 'unknown'), RangeError)
  assert.throws(() => checkpointH2('a', 'plain', 'unknown'), RangeError)
  for (const invalid of [null, [], {}, 'return true', () => assert.fail()]) {
    assert.equal(oracleH2(invalid, 'a').pass, false)
  }
})
