import test from 'node:test'
import assert from 'node:assert/strict'

// Test-first contract checks for the remaining offline cards. Implementations are
// intentionally absent until each card has an approved fixture and hidden oracle.
const cards = [
  ['H3', './H3.mjs', ['scoreH3', 'compareH3']],
  ['H4', './H4.mjs', ['scoreH4', 'compareH4']],
  ['H6', './H6.mjs', ['scoreH6', 'compareH6']],
  ['H7', './H7.mjs', ['scoreH7', 'compareH7']],
  ['H8', './H8.mjs', ['scoreH8', 'compareH8']],
  ['H9', './H9.mjs', ['scoreH9', 'compareH9']],
  ['H10', './H10.mjs', ['scoreH10', 'compareH10']],
]

for (const [card, path, exports] of cards) {
  test(`${card} offline oracle exposes its pre-registered scoring contract`, async () => {
    const module = await import(path)
    for (const name of exports) assert.equal(typeof module[name], 'function', `${card} missing ${name}`)
  })
}

// These are deliberately failing until fixtures and private expected answers are
// supplied. They prevent a card from being marked prepared with only prose.
