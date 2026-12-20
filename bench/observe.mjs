// bench/observe.mjs
// EdgeForge benchmark observer: outgoing-only OpenAI-compatible relay.
//
// Design rules honoured here:
// - Relays the raw request body byte-for-byte (digest recorded, body not rewritten).
// - Records ID markers (counts), tool call/result IDs, and usage counters only.
//   Raw payloads, secrets (apiKey), private reasoning and permissions are never stored.
// - Streamed responses are forwarded incrementally (first chunk before upstream end).
// - Zero runtime dependencies. Node >= 22. ESM.
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { Readable } from 'node:stream'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]'])
const HOP_BY_HOP_HEADERS = new Set([
  'host', 'connection', 'keep-alive', 'proxy-authenticate',
  'proxy-authorization', 'te', 'trailers', 'transfer-encoding', 'upgrade'
])

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_MARKERS_PATH = join(repoRoot, 'bench', 'fixtures', 'markers.json')

const sha256Hex = (buf) => createHash('sha256').update(buf).digest('hex')

function loadAllowList(markers) {
  const allow = Array.isArray(markers)
    ? markers
    : markers && typeof markers === 'object' ? markers.allow : null
  if (!Array.isArray(allow) || allow.some(id => typeof id !== 'string' || !id)) {
    throw new Error('markers must be an allowlist of ids or a fixture object with an allow array')
  }
  return allow.slice()
}

function usageFromPayload(payload) {
  const usage = payload && typeof payload === 'object' ? payload.usage : undefined
  if (!usage || typeof usage !== 'object') return null
  const pick = (...keys) => {
    for (const key of keys) if (typeof usage[key] === 'number') return usage[key]
    return null
  }
  return {
    inputTokens: pick('prompt_tokens', 'input_tokens'),
    outputTokens: pick('completion_tokens', 'output_tokens')
  }
}

function sortDeep(value) {
  if (Array.isArray(value)) return value.map(sortDeep)
  if (value && typeof value === 'object') {
    const sorted = {}
    for (const key of Object.keys(value).sort()) sorted[key] = sortDeep(value[key])
    return sorted
  }
  return value
}

function contentPartTypes(content) {
  if (content == null) return []
  if (typeof content === 'string') return ['text']
  if (Array.isArray(content)) {
    return content.map(part => (
      part && typeof part === 'object' && typeof part.type === 'string' ? part.type : 'unknown'
    ))
  }
  return ['unknown']
}

// Stable envelope for on/off equivalence checks: model, message roles with
// content part TYPES (never text), tool definition names, and remaining
// request options with keys sorted at every level.
export function normalizeRequest(body) {
  let parsed = body
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  else if (parsed instanceof Uint8Array) parsed = JSON.parse(Buffer.from(parsed).toString('utf8'))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('normalizeRequest expects a chat-completions JSON object')
  }
  const messages = Array.isArray(parsed.messages) ? parsed.messages.map(message => ({
    role: message && typeof message === 'object' && typeof message.role === 'string' ? message.role : null,
    contentTypes: contentPartTypes(message && typeof message === 'object' ? message.content : undefined)
  })) : []
  const tools = Array.isArray(parsed.tools) ? parsed.tools.map(tool => {
    if (!tool || typeof tool !== 'object') return null
    if (tool.function && typeof tool.function === 'object' && typeof tool.function.name === 'string') {
      return tool.function.name
    }
    return typeof tool.name === 'string' ? tool.name : null
  }) : []
  const options = {}
  for (const key of Object.keys(parsed).sort()) {
    if (key === 'model' || key === 'messages' || key === 'tools') continue
    options[key] = sortDeep(parsed[key])
  }
  return {
    model: typeof parsed.model === 'string' ? parsed.model : null,
    messages,
    tools,
    options
  }
}

export function createObserver({ upstream, markers, log } = {}) {
  let mode
  let handler = null
  let base = null
  let apiKey = null
  if (typeof upstream === 'function') {
    mode = 'handler'
    handler = upstream
  } else if (upstream && typeof upstream === 'object' && typeof upstream.url === 'string') {
    let url
    try {
      url = new URL(upstream.url)
    } catch {
      throw new Error(`observer upstream url is not a valid URL: ${upstream.url}`)
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error(`observer upstream protocol must be http or https: ${url.protocol}`)
    }
    if (!LOOPBACK_HOSTS.has(url.hostname)) {
      throw new Error(`observer upstream must bind to loopback (127.0.0.1, localhost, [::1]), got ${url.hostname}`)
    }
    mode = 'url'
    base = url
    apiKey = typeof upstream.apiKey === 'string' ? upstream.apiKey : null
  } else {
    throw new Error('observer upstream must be { url, apiKey } or a handler function')
  }

  // Default marker fixture is read from the repo root (bench/fixtures/markers.json).
  const allowList = markers === undefined
    ? loadAllowList(JSON.parse(readFileSync(DEFAULT_MARKERS_PATH, 'utf8')))
    : loadAllowList(markers)

  const records = []
  const note = typeof log === 'function' ? log : () => {}

  function observeRequest(raw) {
    const text = raw.toString('utf8')
    // B02: count only allowlisted markers; unlisted payload text is never stored.
    const found = {}
    for (const marker of allowList) {
      let count = 0
      let index = text.indexOf(marker)
      while (index !== -1) {
        count += 1
        index = text.indexOf(marker, index + marker.length)
      }
      if (count > 0) found[marker] = count
    }
    // B03: ordered tool call ids; result ids paired to their call id.
    const toolCalls = []
    let parsed = null
    try {
      parsed = JSON.parse(text)
    } catch { /* non-JSON body: still relayed, no tool extraction */ }
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.messages)) {
      for (const message of parsed.messages) {
        if (!message || typeof message !== 'object') continue
        if (message.role === 'assistant' && Array.isArray(message.tool_calls)) {
          for (const call of message.tool_calls) {
            if (call && typeof call.id === 'string') toolCalls.push({ id: call.id, resultId: null })
          }
        } else if (message.role === 'tool' && typeof message.tool_call_id === 'string') {
          const entry = toolCalls.find(item => item.id === message.tool_call_id && item.resultId === null)
          if (entry) entry.resultId = message.tool_call_id
        }
      }
    }
    const record = { digest: sha256Hex(raw), markers: found, toolCalls, usage: null }
    records.push(record)
    note('request', { digest: record.digest, markerKinds: Object.keys(found).length, toolCalls: toolCalls.length })
    return record
  }

  function scanSseLine(line, record) {
    if (!line.startsWith('data:')) return
    const payload = line.slice(5).trim()
    if (!payload || payload === '[DONE]') return
    try {
      const usage = usageFromPayload(JSON.parse(payload))
      if (usage) record.usage = usage
    } catch { /* ignore malformed SSE payload */ }
  }

  function scanStreamText(text, record) {
    let pending = text
    let newline = pending.indexOf('\n')
    while (newline !== -1) {
      scanSseLine(pending.slice(0, newline).trim(), record)
      pending = pending.slice(newline + 1)
      newline = pending.indexOf('\n')
    }
    return pending
  }

  function toBytes(chunk) {
    if (Buffer.isBuffer(chunk)) return chunk
    if (typeof chunk === 'string') return Buffer.from(chunk)
    return Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength)
  }

  let server = null

  function ensureServer() {
    if (server) return server
    server = createServer((req, res) => {
      const chunks = []
      req.on('data', chunk => chunks.push(chunk))
      req.on('error', err => {
        note('request-error', { message: String(err && err.message) })
        if (!res.headersSent) res.writeHead(400)
        res.end()
      })
      req.on('end', () => {
        const raw = Buffer.concat(chunks)
        const record = observeRequest(raw)
        const run = async () => {
          if (mode === 'handler') {
            const result = await handler({ method: req.method, path: req.url, headers: req.headers, body: raw })
            if (result && typeof result[Symbol.asyncIterator] === 'function') {
              res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' })
              let pending = ''
              for await (const chunk of result) {
                const bytes = toBytes(chunk)
                pending = scanStreamText(pending + bytes.toString('utf8'), record)
                res.write(bytes)
              }
              const tail = pending.trim()
              if (tail) scanSseLine(tail, record)
              res.end()
              return
            }
            if (result && typeof result.status === 'number') {
              const headers = {}
              if (typeof result.headers?.forEach === 'function') {
                result.headers.forEach((value, key) => {
                  if (!HOP_BY_HOP_HEADERS.has(key.toLowerCase())) headers[key] = value
                })
              }
              res.writeHead(result.status, headers)
              if (result.body) {
                const collected = []
                for await (const chunk of Readable.fromWeb(result.body)) {
                  const bytes = toBytes(chunk)
                  collected.push(bytes)
                  res.write(bytes)
                }
                try {
                  const usage = usageFromPayload(JSON.parse(Buffer.concat(collected).toString('utf8')))
                  if (usage) record.usage = usage
                } catch { /* non-JSON response: usage stays null */ }
              }
              res.end()
              return
            }
            throw new Error('upstream handler must return a Response or an async iterable')
          }
          // B06: url mode. Raw body forwarded unchanged; apiKey attached but never recorded.
          const headers = {}
          for (const [key, value] of Object.entries(req.headers)) {
            if (!HOP_BY_HOP_HEADERS.has(key.toLowerCase())) headers[key] = value
          }
          if (apiKey) headers.authorization = `Bearer ${apiKey}`
          const target = new URL(req.url, base)
          if (!LOOPBACK_HOSTS.has(target.hostname)) {
            throw new Error(`observer relay target must be loopback, got ${target.hostname}`)
          }
          const upstreamResponse = await fetch(target, { method: req.method, headers, body: raw })
          const contentType = upstreamResponse.headers.get('content-type') ?? ''
          const stream = contentType.includes('text/event-stream')
          const headersOut = {}
          upstreamResponse.headers.forEach((value, key) => {
            if (!HOP_BY_HOP_HEADERS.has(key.toLowerCase())) headersOut[key] = value
          })
          res.writeHead(upstreamResponse.status, headersOut)
          if (upstreamResponse.body) {
            let pending = ''
            const collected = []
            for await (const chunk of Readable.fromWeb(upstreamResponse.body)) {
              const bytes = toBytes(chunk)
              res.write(bytes)
              collected.push(bytes)
              if (stream) pending = scanStreamText(pending + bytes.toString('utf8'), record)
            }
            if (stream) {
              const tail = pending.trim()
              if (tail) scanSseLine(tail, record)
            } else {
              try {
                const usage = usageFromPayload(JSON.parse(Buffer.concat(collected).toString('utf8')))
                if (usage) record.usage = usage
              } catch { /* non-JSON response: usage stays null */ }
            }
          }
          res.end()
        }
        run().catch(err => {
          note('relay-error', { message: String(err && err.message) })
          if (!res.headersSent) res.writeHead(502)
          res.end()
        })
      })
    })
    return server
  }

  return {
    async listen() {
      const srv = ensureServer()
      if (srv.listening) return this.address()
      await new Promise((resolve, reject) => {
        const onError = (err) => reject(err)
        srv.once('error', onError)
        srv.listen(0, '127.0.0.1', () => {
          srv.off('error', onError)
          resolve()
        })
      })
      note('listen', this.address())
      return this.address()
    },
    address() {
      if (!server || !server.listening) return null
      const addr = server.address()
      return { host: addr.address, port: addr.port }
    },
    async close() {
      if (!server || !server.listening) return
      await new Promise(resolve => {
        server.close(resolve)
        server.closeAllConnections()
      })
      note('close', null)
    },
    records() {
      return records.map(record => ({
        digest: record.digest,
        markers: { ...record.markers },
        toolCalls: record.toolCalls.map(entry => ({ id: entry.id, resultId: entry.resultId })),
        usage: record.usage ? { ...record.usage } : null
      }))
    }
  }
}