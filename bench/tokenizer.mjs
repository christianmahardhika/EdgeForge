// bench/tokenizer.mjs
// Zero-dependency BPE token counting for the EdgeForge benchmark lane (LN-020).
//
// Loads the frozen tokenizer artifact recorded in bench/manifest.json
// (model.tokenizer.path): vocab.json + merges.txt + tokenizer.json.
//
// Two counting modes:
//   - DEFAULT "ignore_merges" mode: matches the artifact metadata
//     (tokenizer.json ignore_merges:true). Pre-tokenize -> byte-map -> exact
//     vocab lookup; on a miss, fall back to per-byte tokens.
//   - useMerges:true mode: full byte-level BPE (repeated lowest-rank pair
//     merges). This is what the live serving runtime actually does; verified
//     against the Strata server's usage.prompt_tokens (see LN-020).
//
// R4 discipline: returned ids and counts are exact; every id is a valid index
// into the inverse vocab. No silent special-token injection.
import { readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const MODULE_DIR = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = join(MODULE_DIR, '..')
const MANIFEST_PATH = join(REPO_ROOT, 'bench', 'manifest.json')

// QWEN35 pre-tokenization pattern (llama.cpp LLAMA_VOCAB_PRE_TYPE_QWEN35).
// Fallback used only if tokenizer.json omits pre_pattern.
const QWEN35_PRE_PATTERN =
  "(?:'[sS]|'[tT]|'[rR][eE]|'[vV][eE]|'[mM]|'[lL][lL]|'[dD])|[^\\r\\n\\p{L}\\p{N}]?[\\p{L}\\p{M}]+|\\p{N}| ?[^\\s\\p{L}\\p{M}\\p{N}]+[\\r\\n]*|\\s*[\\r\\n]+|\\s+(?!\\S)|\\s+"

// Byte-level BPE byte map. NOT the standard GPT-2 bytes_to_unicode: identity
// for bytes 33..126 and 161..255 (except 173); the remaining bytes
// {0..32, 127..160, 173} map to chr(256+n) in ascending byte order.
// Derived empirically against vocab.json (LN-020).
function buildByteMap() {
  const map = new Array(256)
  const mapped = []
  for (let b = 0; b < 256; b++) {
    const identity = (b >= 33 && b <= 126) || (b >= 161 && b <= 255 && b !== 173)
    if (identity) map[b] = String.fromCharCode(b)
    else mapped.push(b)
  }
  mapped.forEach((b, n) => { map[b] = String.fromCharCode(256 + n) })
  return map
}
const BYTE_TO_UNICODE = buildByteMap()
const UNICODE_TO_BYTE = new Map()
for (let b = 0; b < 256; b++) UNICODE_TO_BYTE.set(BYTE_TO_UNICODE[b], b)

function pieceToUnicode(piece) {
  const bytes = Buffer.from(piece, 'utf8')
  let out = ''
  for (const b of bytes) out += BYTE_TO_UNICODE[b]
  return out
}

// Resolve the tokenizer directory: explicit option, then a portable env path,
// else the frozen manifest. The env path lets another host supply the same
// frozen artifact without rewriting machine-specific manifest metadata.
async function resolveTokenizerDir(options) {
  const explicit = options && typeof options.dir === 'string' && options.dir.length > 0
    ? options.dir
    : process.env.EDGEFORGE_TOKENIZER_DIR
  if (explicit) return resolve(explicit)
  const raw = await readFile(MANIFEST_PATH, 'utf8')
  const manifest = JSON.parse(raw)
  const path = manifest?.model?.tokenizer?.path
  if (typeof path !== 'string' || path.length === 0) {
    throw new Error('manifest does not specify model.tokenizer.path; set EDGEFORGE_TOKENIZER_DIR')
  }
  return resolve(path)
}

// Parse merges.txt: CRLF line endings, no trailing newline, one "a b" pair per
// line. Returns the list of merge keys in rank order.
function parseMerges(text) {
  return text
    .split('\n')
    .map((line) => line.replace(/\r$/, ''))
    .filter((line) => line.length > 0)
}

// Validate artifact metadata against the parsed vocab/merges. Throws with a
// reason on any mismatch (R5: reported as a reason, never silently accepted).
function validateArtifact(vocab, mergeLines, meta) {
  const reasons = []
  if (typeof meta.vocab_size !== 'number') reasons.push('tokenizer.json missing vocab_size')
  if (typeof meta.n_merges !== 'number') reasons.push('tokenizer.json missing n_merges')
  if (reasons.length === 0) {
    const vocabCount = Object.keys(vocab).length
    if (vocabCount !== meta.vocab_size) {
      reasons.push(`vocab.json has ${vocabCount} entries, tokenizer.json declares ${meta.vocab_size}`)
    }
    if (mergeLines.length !== meta.n_merges) {
      reasons.push(`merges.txt has ${mergeLines.length} merges, tokenizer.json declares ${meta.n_merges}`)
    }
  }
  // every single-byte token must exist (required by the ignore_merges fallback)
  for (let b = 0; b < 256; b++) {
    if (!(BYTE_TO_UNICODE[b] in vocab)) {
      reasons.push(`byte token for byte ${b} (${JSON.stringify(BYTE_TO_UNICODE[b])}) missing from vocab`)
      break
    }
  }
  const special = meta.special_ids || {}
  for (const key of ['tokenizer.ggml.eos_token_id', 'tokenizer.ggml.padding_token_id']) {
    const id = special[key]
    if (typeof id !== 'number' || id < 0 || id >= meta.vocab_size) {
      reasons.push(`${key} is not a valid token id (${String(id)})`)
    }
  }
  if (reasons.length > 0) {
    throw new Error('tokenizer artifact failed validation: ' + reasons.join('; '))
  }
}

// Build the encoder closure over vocab/merges/pattern. Returns
// encode(text, useMerges) -> number[].
function buildEncoder(vocab, rank, prePattern) {
  const preRe = new RegExp(prePattern, 'gu')
  const encodeIgnoreMerges = (text) => {
    const ids = []
    for (const match of text.matchAll(preRe)) {
      const mapped = pieceToUnicode(match[0])
      if (mapped in vocab) { ids.push(vocab[mapped]); continue }
      // byte-level fallback: every mapped char is a single byte token
      for (const ch of mapped) {
        const id = vocab[ch]
        if (id === undefined) throw new Error('byte token missing from vocab: ' + JSON.stringify(ch))
        ids.push(id)
      }
    }
    return ids
  }
  const encodeBpe = (text) => {
    const ids = []
    for (const match of text.matchAll(preRe)) {
      const mapped = pieceToUnicode(match[0])
      let tokens = [...mapped]
      while (tokens.length > 1) {
        let bestRank = -1
        for (let i = 0; i + 1 < tokens.length; i++) {
          const r = rank.get(tokens[i] + ' ' + tokens[i + 1])
          if (r !== undefined && (bestRank === -1 || r < bestRank)) bestRank = r
        }
        if (bestRank === -1) break
        const next = []
        for (let i = 0; i < tokens.length; ) {
          if (i + 1 < tokens.length && rank.get(tokens[i] + ' ' + tokens[i + 1]) === bestRank) {
            next.push(tokens[i] + tokens[i + 1]); i += 2
          } else { next.push(tokens[i]); i += 1 }
        }
        tokens = next
      }
      for (const t of tokens) {
        const id = vocab[t]
        if (id === undefined) throw new Error('BPE result missing from vocab: ' + JSON.stringify(t))
        ids.push(id)
      }
    }
    return ids
  }
  return (text, useMerges) => (useMerges ? encodeBpe(text) : encodeIgnoreMerges(text))
}

// Decode ids back to a string. Each token string is a byte-mapped sequence;
// reverse-map to bytes and UTF-8 decode. Round-trips encode() for valid text.
function buildDecoder(inverseVocab) {
  return (ids) => {
    if (!Array.isArray(ids)) throw new Error('decode expects an array of token ids')
    const bytes = []
    for (const id of ids) {
      if (!Number.isInteger(id) || id < 0 || id >= inverseVocab.length) {
        throw new Error('token id out of range: ' + String(id))
      }
      const tokenStr = inverseVocab[id]
      if (tokenStr === undefined) throw new Error('token id missing from vocab: ' + String(id))
      for (const ch of tokenStr) {
        const b = UNICODE_TO_BYTE.get(ch)
        if (b === undefined) throw new Error('token char not in byte map: ' + JSON.stringify(ch))
        bytes.push(b)
      }
    }
    return Buffer.from(bytes).toString('utf8')
  }
}

// ---- chat template: deterministic text-only subset of chat_template.jinja ----

const SUPPORTED_EFFORTS = ['xhigh', 'high', 'low', 'off']

function renderContent(content) {
  if (typeof content === 'string') return content
  throw new Error('unsupported content (' + (content === null ? 'null' : typeof content) + '); the text-only subset requires string content')
}

function renderReasoning(reasoning) {
  if (typeof reasoning === 'string') return reasoning
  throw new Error('unsupported reasoning (' + typeof reasoning + '); the text-only subset requires a string')
}

function renderToolCalls(toolCalls) {
  if (!Array.isArray(toolCalls)) throw new Error('tool_calls must be an array')
  let out = ''
  for (const toolCall of toolCalls) {
    if (toolCall === null || typeof toolCall !== 'object') throw new Error('each tool_call must be an object')
    let name
    let args
    if (toolCall.function && typeof toolCall.function === 'object' && !Array.isArray(toolCall.function)) {
      name = toolCall.function.name !== undefined ? String(toolCall.function.name) : ''
      args = toolCall.function.arguments
    } else {
      name = toolCall.name !== undefined ? String(toolCall.name) : ''
      args = toolCall.arguments
    }
    out += '<tool_call>\n<function=' + name + '>\n'
    if (args !== null && args !== undefined && typeof args === 'object' && !Array.isArray(args)) {
      for (const [k, v] of Object.entries(args)) {
        out += '<parameter=' + k + '>\n'
        out += typeof v === 'string' ? v : JSON.stringify(v)
        out += '\n</parameter>\n'
      }
    } else if (args !== null && args !== undefined && !(typeof args === 'string' && args.trim() === '')) {
      throw new Error('unexpected argument types. Expected dict.')
    }
    out += '</function>\n<tool_call>'
  }
  return out
}

// Deterministic port of the template's tool-result reordering pass. Runs are
// sorted by the matching assistant tool_call id when every explicit id
// resolves; otherwise insertion order is preserved.
function reorderToolResults(messages) {
  const order = { messages: [], callIds: [], pending: [], unresolved: false }
  for (const message of [...messages, null]) {
    if (message === null || message.role !== 'tool') {
      if (!order.unresolved) order.pending.sort((a, b) => a.position - b.position)
      for (const item of order.pending) order.messages.push(item.message)
      order.pending = []
      order.unresolved = false
      if (message !== null) {
        if (message.role === 'assistant') {
          order.callIds = []
          for (const call of message.tool_calls || []) {
            if (call && typeof call === 'object' && call.id !== null && call.id !== undefined) {
              order.callIds.push(String(call.id))
            }
          }
        }
        order.messages.push(message)
      }
    } else {
      const cid = message.tool_call_id
      let position = null
      if (cid !== null && cid !== undefined) {
        for (let i = 0; i < order.callIds.length; i++) {
          if (order.callIds[i] === String(cid)) { position = i; break }
        }
      }
      if (position === null) order.unresolved = true
      order.pending.push({ position, message })
    }
  }
  return order.messages
}

function resolveEffort(reasoningEffort, enableThinking) {
  if (reasoningEffort !== undefined && !SUPPORTED_EFFORTS.includes(reasoningEffort)) {
    throw new Error('reasoningEffort must be one of ' + SUPPORTED_EFFORTS.join(', ') + '; got ' + JSON.stringify(reasoningEffort))
  }
  if (enableThinking === undefined) {
    return reasoningEffort !== undefined ? reasoningEffort : 'high'
  }
  if (typeof enableThinking !== 'boolean') {
    throw new Error('enableThinking must be a boolean or undefined')
  }
  if (enableThinking === true) {
    if (reasoningEffort === 'off') {
      throw new Error('conflicting thinking settings: enable_thinking=true with reasoning_effort=off')
    }
    return reasoningEffort !== undefined ? reasoningEffort : 'high'
  }
  if (reasoningEffort !== undefined && reasoningEffort !== 'off') {
    throw new Error('conflicting thinking settings: enable_thinking=false with reasoning_effort=' + reasoningEffort)
  }
  return 'off'
}

// Render the prompt into ordered parts. Structural control tokens are
// { special } (each emitted as a single token id); everything else is { text }
// (tokenized as plain text with no special matching). This mirrors the served
// runtime: message content is data (allow_special=false), control tokens are
// structure. Validated against the live server's usage.prompt_tokens (LN-020).
function renderPromptParts(messages, options = {}) {
  const {
    addGenerationPrompt = true,
    reasoningEffort = undefined,
    enableThinking = undefined,
    preserveThinking = true,
    tools = undefined,
  } = options
  if (tools !== undefined) throw new Error('tools are not supported in the text-only subset')
  if (!Array.isArray(messages)) throw new Error('messages must be an array')
  const effort = resolveEffort(reasoningEffort, enableThinking)

  const parts = []
  const sp = (s) => parts.push({ special: s })
  const tx = (s) => parts.push({ text: s })

  sp('<|im_start|>')
  tx('system\nReasoning effort is set to ' + effort + '.')
  sp('<|im_end|>')
  tx('\n')

  const ordered = reorderToolResults(messages)
  let lastUser = -1
  if (preserveThinking === false) {
    ordered.forEach((m, i) => { if (m.role === 'user') lastUser = i })
  }

  ordered.forEach((message, index) => {
    const role = message.role === 'developer' ? 'system' : message.role
    if (role === 'system' || role === 'user') {
      sp('<|im_start|>')
      tx(role + '\n')
      tx(renderContent(message.content))
      sp('<|im_end|>')
      tx('\n')
    } else if (role === 'assistant') {
      let reasoning = ''
      if (preserveThinking === false && index < lastUser) {
        reasoning = ''
      } else if ('reasoning_content' in message) {
        reasoning = renderReasoning(message.reasoning_content).trim()
      } else if ('reasoning' in message) {
        reasoning = renderReasoning(message.reasoning).trim()
      }
      const content = renderContent(message.content).trim()
      sp('<|im_start|>')
      tx('assistant\n')
      sp('<think>')
      tx(reasoning)
      sp('</think>')
      tx(content)
      if (message.tool_calls) tx(renderToolCalls(message.tool_calls))
      sp('<|im_end|>')
      tx('\n')
    } else if (role === 'tool') {
      sp('<|im_start|>')
      tx('tool\n')
      tx(renderContent(message.content))
      tx('\n')
      sp('<|im_end|>')
      tx('\n')
    } else {
      throw new Error('unexpected message role ' + JSON.stringify(message.role))
    }
  })

  if (addGenerationPrompt) {
    sp('<|im_start|>')
    tx('assistant\n')
    sp('<think>')
    if (effort === 'off') sp('</think>')
  }
  return parts
}

function partsToText(parts) {
  let out = ''
  for (const p of parts) out += p.special !== undefined ? p.special : p.text
  return out
}

export async function loadTokenizer(options = {}) {
  const dir = await resolveTokenizerDir(options)
  const [vocabRaw, mergesRaw, metaRaw] = await Promise.all([
    readFile(join(dir, 'vocab.json'), 'utf8'),
    readFile(join(dir, 'merges.txt'), 'utf8'),
    readFile(join(dir, 'tokenizer.json'), 'utf8'),
  ])
  const vocab = JSON.parse(vocabRaw)
  const meta = JSON.parse(metaRaw)
  const mergeLines = parseMerges(mergesRaw)
  validateArtifact(vocab, mergeLines, meta)

  const rank = new Map()
  mergeLines.forEach((line, i) => rank.set(line, i))
  const inverseVocab = new Array(meta.vocab_size)
  for (const [str, id] of Object.entries(vocab)) inverseVocab[id] = str

  const prePattern = typeof meta.pre_pattern === 'string' && meta.pre_pattern.length > 0
    ? meta.pre_pattern
    : QWEN35_PRE_PATTERN
  const encode = buildEncoder(vocab, rank, prePattern)
  const decode = buildDecoder(inverseVocab)

  const special = meta.special_ids || {}
  const eosTokenId = special['tokenizer.ggml.eos_token_id']
  const paddingTokenId = special['tokenizer.ggml.padding_token_id']

  // Structural control-token ids, resolved via the vocab (never by rank
  // arithmetic). The chat template emits exactly these four control tokens.
  const specialIds = new Map()
  for (const s of ['<|im_start|>', '<|im_end|>', '<think>', '</think>']) {
    const id = vocab[s]
    if (id === undefined) throw new Error('structural special token not in vocab: ' + JSON.stringify(s))
    specialIds.set(s, id)
  }

  const tokenizer = {
    dir,
    vocabSize: meta.vocab_size,
    nMerges: meta.n_merges,
    eosTokenId,
    paddingTokenId,
    addBosToken: meta.add_bos_token === true,
    ignoreMergesMetadata: meta.ignore_merges === true,
    countTokens(text, opts = {}) {
      if (typeof text !== 'string') throw new Error('countTokens expects a string')
      return encode(text, opts.useMerges === true).length
    },
    encode(text, opts = {}) {
      if (typeof text !== 'string') throw new Error('encode expects a string')
      return encode(text, opts.useMerges === true)
    },
    decode(ids) {
      return decode(ids)
    },
    chatTemplate(messages, opts = {}) {
      return partsToText(renderPromptParts(messages, opts))
    },
    // Model 2 counting: structural specials are single token ids; text segments
    // are encoded in the requested mode. count() is the exact served-runtime
    // prompt length when useMerges:true (validated against the live server).
    countPromptMessages(messages, opts = {}) {
      const parts = renderPromptParts(messages, opts)
      const ids = []
      for (const p of parts) {
        if (p.special !== undefined) {
          const id = specialIds.get(p.special)
          if (id === undefined) throw new Error('structural special has no id: ' + JSON.stringify(p.special))
          ids.push(id)
        } else {
          for (const id of encode(p.text, opts.useMerges === true)) ids.push(id)
        }
      }
      return Object.freeze({ text: partsToText(parts), ids: Object.freeze(ids), count: ids.length })
    },
  }
  return Object.freeze(tokenizer)
}

// CLI guard: node bench/tokenizer.mjs --text "..." | --file <path>
async function main() {
  const args = process.argv.slice(2)
  let text = null
  let filePath = null
  let useMerges = false
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--text') text = args[++i]
    else if (a === '--file') filePath = args[++i]
    else if (a === '--use-merges') useMerges = true
    else if (a === '--help' || a === '-h') {
      console.log('usage: node bench/tokenizer.mjs (--text "..." | --file <path>) [--use-merges]')
      return
    } else {
      console.error('unknown argument: ' + a)
      process.exitCode = 2
      return
    }
  }
  const tokenizer = await loadTokenizer()
  if (text !== null) {
    const ids = tokenizer.encode(text, { useMerges })
    process.stdout.write(JSON.stringify({ tokens: ids.length, ids }) + '\n')
  } else if (filePath !== null) {
    const content = await readFile(filePath, 'utf8')
    const ids = tokenizer.encode(content, { useMerges })
    process.stdout.write(JSON.stringify({ tokens: ids.length, path: filePath }) + '\n')
  } else {
    console.error('provide --text or --file (see --help)')
    process.exitCode = 2
  }
}

const isDirectRun = process.argv[1] ? import.meta.url === pathToFileURL(resolve(process.argv[1])).href : false
if (isDirectRun) {
  main().catch((err) => {
    console.error('tokenizer error: ' + err.message)
    process.exitCode = 1
  })
}