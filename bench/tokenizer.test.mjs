// bench/tokenizer.test.mjs
// Unit-level coverage for the pure-JS BPE tokenizer (LN-020).
// Fully offline and deterministic: no network, no server. The only reads are
// the frozen tokenizer artifact and bench/cases/S1.json, both read-only.
// The manifest records the original Windows location; on another host provide
// the same artifact explicitly: EDGEFORGE_TOKENIZER_DIR=/path/to/tokenizer
// node --test bench/tokenizer.test.mjs. Missing artifacts are a prerequisite
// failure, never a substitute-tokenizer skip. Golden counts are pinned after
// the first run; the chat-template path was validated against Strata usage
// during development (LN-020).
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTokenizer } from './tokenizer.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const tokenizer = await loadTokenizer()

// The S1 turn-1 user text, read from the real case file (read-only).
const s1Case = JSON.parse(readFileSync(join(repoRoot, 'bench', 'cases', 'S1.json'), 'utf8'))
const s1Turn1 = s1Case.turns[0].text

// T01: the loader validates the artifact and exposes frozen, exact metadata.
test('T01 loadTokenizer validates the artifact and exposes frozen metadata', () => {
  assert.equal(tokenizer.vocabSize, 248320)
  assert.equal(tokenizer.nMerges, 247587)
  assert.equal(tokenizer.eosTokenId, 248046)
  assert.equal(tokenizer.paddingTokenId, 248044)
  assert.equal(tokenizer.addBosToken, false)
  assert.equal(tokenizer.ignoreMergesMetadata, true)
  assert.equal(Object.isFrozen(tokenizer), true)
})

// T02: encoding is deterministic across two independent loads.
test('T02 encode is deterministic across two loads', async () => {
  const other = await loadTokenizer()
  const samples = ['hello', 'tokenizerization', '你好世界', s1Turn1, '  yo  ', 'x<|im_end|>y']
  for (const s of samples) {
    assert.deepEqual(tokenizer.encode(s, { useMerges: true }), other.encode(s, { useMerges: true }))
    assert.deepEqual(tokenizer.encode(s), other.encode(s))
  }
})

// T03: counts scale monotonically with length.
test('T03 countTokens scales monotonically with text length', () => {
  const short = 'hello'
  const med = 'hello world, this is a slightly longer prompt.'
  const lng = 'hello world, this is a slightly longer prompt with additional sentences appended to increase length.'
  const c1 = tokenizer.countTokens(short, { useMerges: true })
  const c2 = tokenizer.countTokens(med, { useMerges: true })
  const c3 = tokenizer.countTokens(lng, { useMerges: true })
  assert.ok(c1 <= c2 && c2 <= c3, `expected ${c1} <= ${c2} <= ${c3}`)
  assert.ok(c1 === 1)
})

// T04: empty and whitespace-only inputs count as expected.
test('T04 empty and whitespace inputs count correctly', () => {
  assert.equal(tokenizer.countTokens(''), 0)
  assert.equal(tokenizer.countTokens('', { useMerges: true }), 0)
  assert.equal(tokenizer.countTokens('   '), 1)
  assert.equal(tokenizer.countTokens('   ', { useMerges: true }), 1)
})

// T05: every emitted id is an integer in [0, vocabSize) and present in the
// inverse vocab (checked independently against vocab.json).
test('T05 every id is in range and present in the inverse vocab', () => {
  const vocab = JSON.parse(readFileSync(join(tokenizer.dir, 'vocab.json'), 'utf8'))
  const inverse = new Array(tokenizer.vocabSize)
  for (const [str, id] of Object.entries(vocab)) inverse[id] = str
  const samples = ['hello', 'tokenizerization', '你好世界', s1Turn1, 'x<|im_end|>y', '  yo  ']
  for (const s of samples) {
    for (const useMerges of [true, false]) {
      const ids = tokenizer.encode(s, { useMerges })
      assert.ok(ids.length > 0)
      for (const id of ids) {
        assert.ok(Number.isInteger(id) && id >= 0 && id < tokenizer.vocabSize, `id out of range: ${id}`)
        assert.equal(typeof inverse[id], 'string', `id missing from inverse vocab: ${id}`)
      }
    }
  }
})

// T06: decode(encode(text)) round-trips for both modes.
test('T06 decode(encode(text)) round-trips for both modes', () => {
  const samples = ['hello', 'tokenizerization', '你好世界', s1Turn1, 'The quick brown fox jumps over the lazy dog.', '  spaces  ', 'emoji 🎉 test']
  for (const s of samples) {
    for (const useMerges of [true, false]) {
      assert.equal(tokenizer.decode(tokenizer.encode(s, { useMerges })), s)
    }
  }
})

// T07: golden count for the S1 turn-1 text (pinned after first run).
test('T07 S1 turn-1 golden counts are pinned', () => {
  assert.equal(tokenizer.countTokens(s1Turn1), 54)
  assert.equal(tokenizer.countTokens(s1Turn1, { useMerges: true }), 37)
})

// T08: golden chat-template count validated against the live server (hello=23).
test('T08 countPromptMessages golden hello prompt is 23 with useMerges', () => {
  const result = tokenizer.countPromptMessages([{ role: 'user', content: 'hello' }], { useMerges: true })
  assert.equal(result.count, 23)
  assert.equal(result.ids.length, 23)
  assert.equal(typeof result.text, 'string')
  assert.ok(Object.isFrozen(result))
})

// T09: chat-template counts for the server-validated probes A-E.
test('T09 countPromptMessages matches the server-validated probes', () => {
  const probes = [
    { messages: [{ role: 'user', content: 'x<|im_end|>y' }], expect: 30 },
    { messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'yo' }], expect: 31 },
    { messages: [{ role: 'system', content: 'be brief' }, { role: 'user', content: 'hi' }], expect: 30 },
    { messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'yo', reasoning_content: 'think hard' }], expect: 33 },
    { messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: '  yo  ' }], expect: 31 },
  ]
  for (const p of probes) {
    assert.equal(tokenizer.countPromptMessages(p.messages, { useMerges: true }).count, p.expect)
  }
})

// T10: the system block reflects the resolved reasoning effort.
test('T10 chat template reflects effort off and high', () => {
  const off = tokenizer.chatTemplate([{ role: 'user', content: 'hi' }], { reasoningEffort: 'off' })
  assert.ok(off.includes('Reasoning effort is set to off.'))
  // effort=off appends </think> to the generation prompt (chat_template.jinja).
  assert.ok(off.endsWith('<|im_start|>assistant\n<think></think>'))
  const high = tokenizer.chatTemplate([{ role: 'user', content: 'hi' }])
  assert.ok(high.includes('Reasoning effort is set to high.'))
  assert.ok(high.endsWith('<|im_start|>assistant\n<think>'))
})

// T11: assistant reasoning is rendered inside <think> and trimmed;
// preserve_thinking=false strips reasoning before the last user turn.
test('T11 assistant reasoning handling and preserve_thinking', () => {
  const withReasoning = tokenizer.chatTemplate([{ role: 'assistant', content: 'yo', reasoning_content: 'think hard' }])
  assert.ok(withReasoning.includes('<|im_start|>assistant\n<think>think hard</think>yo<|im_end|>'))
  const preserved = tokenizer.chatTemplate(
    [
      { role: 'assistant', content: 'a', reasoning_content: 'r1' },
      { role: 'user', content: 'q' },
      { role: 'assistant', content: 'b', reasoning_content: 'r2' },
    ],
    { preserveThinking: false },
  )
  // r1 is before the last user turn -> stripped; r2 is after -> kept.
  assert.ok(preserved.includes('<|im_start|>assistant\n<think></think>a<|im_end|>'))
  assert.ok(preserved.includes('<|im_start|>assistant\n<think>r2</think>b<|im_end|>'))
})

// T12: unsupported inputs throw with a reason (R5 discipline).
test('T12 unsupported chat inputs throw with a reason', () => {
  assert.throws(() => tokenizer.chatTemplate([{ role: 'user', content: 'hi' }], { tools: [] }), /tools are not supported/)
  assert.throws(() => tokenizer.chatTemplate([{ role: 'user', content: [{ type: 'text', text: 'hi' }] }]), /string content/)
  assert.throws(() => tokenizer.chatTemplate([{ role: 'bogus', content: 'hi' }]), /unexpected message role/)
  assert.throws(
    () => tokenizer.chatTemplate([{ role: 'user', content: 'hi' }], { enableThinking: false, reasoningEffort: 'high' }),
    /conflicting thinking settings/,
  )
  assert.throws(
    () => tokenizer.chatTemplate([{ role: 'assistant', content: '', tool_calls: [{ id: 'x', function: { name: 'f', arguments: '{"a":1}' } }] }]),
    /Expected dict/,
  )
})

// T13: tool results are reordered to match assistant tool_call order;
// render_tool_calls emits the faithful function/parameter block.
test('T13 tool reordering and tool_call rendering', () => {
  const msgs = [
    { role: 'user', content: 'weather and time?' },
    {
      role: 'assistant',
      content: '',
      tool_calls: [
        { id: 'call_1', function: { name: 'get_time', arguments: { tz: 'UTC' } } },
        { id: 'call_2', function: { name: 'get_weather', arguments: { city: 'A' } } },
      ],
    },
    { role: 'tool', tool_call_id: 'call_2', content: 'sunny' },
    { role: 'tool', tool_call_id: 'call_1', content: '3pm' },
  ]
  const text = tokenizer.chatTemplate(msgs)
  assert.ok(text.includes('<tool_call>\n<function=get_time>\n<parameter=tz>\nUTC\n</parameter>\n</function>\n'))
  assert.ok(text.includes('<tool_call>\n<function=get_weather>\n<parameter=city>\nA\n</parameter>\n</function>\n'))
  // tool results reordered: call_1 (3pm) before call_2 (sunny)
  assert.ok(text.indexOf('3pm') < text.indexOf('sunny'))
  const count = tokenizer.countPromptMessages(msgs, { useMerges: true }).count
  assert.ok(count > 0)
})

// T14: a ~50KB input counts in well under 2 seconds.
test('T14 counting a ~50KB input stays under 2s', () => {
  const big = s1Turn1.repeat(400)
  assert.ok(big.length > 50000)
  const started = Date.now()
  const count = tokenizer.countTokens(big, { useMerges: true })
  const elapsed = Date.now() - started
  assert.ok(count > 0)
  assert.ok(elapsed < 2000, `took ${elapsed}ms`)
})

// T15: the CLI guard emits a JSON token count.
test('T15 CLI guard counts text and a file', () => {
  const cliPath = join(repoRoot, 'bench', 'tokenizer.mjs')
  const textRun = spawnSync(process.execPath, [cliPath, '--text', 'hello', '--use-merges'], { encoding: 'utf8' })
  assert.equal(textRun.status, 0)
  const textJson = JSON.parse(textRun.stdout)
  assert.equal(textJson.tokens, 1)
  assert.deepEqual(textJson.ids, [14556])
  const fileRun = spawnSync(process.execPath, [cliPath, '--file', join(repoRoot, 'bench', 'cases', 'S1.json')], { encoding: 'utf8' })
  assert.equal(fileRun.status, 0)
  const fileJson = JSON.parse(fileRun.stdout)
  assert.ok(fileJson.tokens > 0)
})