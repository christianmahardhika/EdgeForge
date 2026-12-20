// bench/observe.test.mjs
// Unit-level coverage for the benchmark observer (B01-B08).
// No real strata server: upstream is an injected handler or a local echo server.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { createObserver, normalizeRequest } from './observe.mjs'

const sha256Hex = (buf) => createHash('sha256').update(buf).digest('hex')

function listen(server) {
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)))
}

function echoUpstream(seen) {
  return (request) => {
    seen.push(request)
    return new Response(request.body, { status: 200, headers: { 'content-type': 'application/json' } })
  }
}

function postJson(port, body, path = '/v1/chat/completions') {
  return fetch(`http://127.0.0.1:${port}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body))
  })
}

test('B01 marker fixture defines distinct A and B title and detail markers', () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/markers.json', import.meta.url), 'utf8'))
  assert.ok(Array.isArray(fixture.allow) && fixture.allow.length >= 6)
  assert.equal(new Set(fixture.allow).size, fixture.allow.length)
  const aMarkers = [fixture.a.title, ...fixture.a.details]
  const bMarkers = [fixture.b.title, ...fixture.b.details]
  for (const marker of [...aMarkers, ...bMarkers]) {
    assert.ok(fixture.allow.includes(marker), `${marker} must be allowlisted`)
  }
  const all = [...aMarkers, ...bMarkers]
  assert.equal(new Set(all).size, all.length, 'all A/B markers must be distinct')
  for (const a of aMarkers) {
    for (const b of bMarkers) assert.notEqual(a, b)
  }
})

test('B02 observer counts only allowlisted markers; unlisted payload is never stored', async t => {
  const seen = []
  const observer = createObserver({ upstream: echoUpstream(seen) })
  await observer.listen()
  t.after(() => observer.close())
  const res = await postJson(observer.address().port, {
    model: 'edge-model',
    messages: [
      { role: 'user', content: 'EDGE-A-TITLE export job; EDGE-B-DETAIL-COLOR unrelated' },
      { role: 'tool', tool_call_id: 'call_z', content: 'EDGE-A-DETAIL-UTC applied' },
      { role: 'user', content: 'EDGE-C-UNLISTED plus SECRET-CANARY-77' }
    ]
  })
  assert.equal(res.status, 200)
  await res.text()
  const [record] = observer.records()
  assert.deepEqual(record.markers, {
    'EDGE-A-TITLE': 1,
    'EDGE-A-DETAIL-UTC': 1,
    'EDGE-B-DETAIL-COLOR': 1
  })
  const serialized = JSON.stringify(observer.records())
  assert.ok(!serialized.includes('SECRET-CANARY-77'), 'unlisted marker text must not be stored')
  assert.ok(!serialized.includes('export job'), 'raw message text must not be stored')
})

test('B03 tool call ids stay ordered, results pair to calls, parallel calls distinguishable', async t => {
  const seen = []
  const observer = createObserver({ upstream: echoUpstream(seen) })
  await observer.listen()
  t.after(() => observer.close())
  const fnCall = (id) => ({ id, type: 'function', function: { name: 'tool_x', arguments: '{}' } })
  const res = await postJson(observer.address().port, {
    model: 'edge-model',
    messages: [
      { role: 'user', content: 'EDGE-A-TITLE: export UTC' },
      { role: 'assistant', tool_calls: [fnCall('call_a1')] },
      { role: 'tool', tool_call_id: 'call_a1', content: 'EDGE-A-DETAIL-UTC done' },
      { role: 'user', content: 'EDGE-B-TITLE: unrelated UI' },
      { role: 'assistant', tool_calls: [fnCall('call_b1'), fnCall('call_b2')] },
      { role: 'tool', tool_call_id: 'call_b2', content: 'EDGE-B-DETAIL-COLOR' },
      { role: 'tool', tool_call_id: 'call_b1', content: 'EDGE-B-DETAIL-TIMEZONE' },
      { role: 'assistant', tool_calls: [fnCall('call_a2')] },
      { role: 'tool', tool_call_id: 'call_a2', content: 'EDGE-A-DETAIL-SCHEMA' }
    ]
  })
  assert.equal(res.status, 200)
  await res.text()
  const [record] = observer.records()
  assert.deepEqual(record.toolCalls, [
    { id: 'call_a1', resultId: 'call_a1' },
    { id: 'call_b1', resultId: 'call_b1' },
    { id: 'call_b2', resultId: 'call_b2' },
    { id: 'call_a2', resultId: 'call_a2' }
  ])
})

test('B04 usage counters are read; missing usage stays null', async t => {
  const withUsage = createObserver({
    upstream: () => new Response(JSON.stringify({
      id: 'chatcmpl-1', choices: [], usage: { prompt_tokens: 12, completion_tokens: 5 }
    }))
  })
  const withoutUsage = createObserver({
    upstream: () => new Response(JSON.stringify({ id: 'chatcmpl-2', choices: [] }))
  })
  await withUsage.listen()
  await withoutUsage.listen()
  t.after(async () => {
    await withUsage.close()
    await withoutUsage.close()
  })
  const body = { model: 'edge-model', messages: [{ role: 'user', content: 'EDGE-A-TITLE' }] }
  const first = await postJson(withUsage.address().port, body)
  await first.text()
  const second = await postJson(withoutUsage.address().port, body)
  await second.text()
  assert.deepEqual(withUsage.records()[0].usage, { inputTokens: 12, outputTokens: 5 })
  assert.equal(withoutUsage.records()[0].usage, null)
})

test('B05 non-loopback upstream rejected; observer binds loopback only', async t => {
  assert.throws(() => createObserver({ upstream: { url: 'http://10.0.0.5:8080/v1', apiKey: 'k' } }), /loopback/)
  assert.throws(() => createObserver({ upstream: { url: 'https://api.example.com/v1' } }), /loopback/)
  assert.ok(createObserver({ upstream: { url: 'http://[::1]:8080/v1' } }))
  const observer = createObserver({ upstream: { url: 'http://localhost:9/v1', apiKey: 'k' } })
  t.after(() => observer.close())
  const address = await observer.listen()
  assert.equal(address.host, '127.0.0.1')
  assert.ok(address.port > 0)
})

test('B06 relayed request body digest is unchanged (handler mode)', async t => {
  const seen = []
  const observer = createObserver({ upstream: echoUpstream(seen) })
  await observer.listen()
  t.after(() => observer.close())
  const body = Buffer.from(JSON.stringify({
    model: 'edge-model',
    messages: [{ role: 'user', content: 'EDGE-A-TITLE export' }],
    temperature: 0.2
  }))
  const res = await postJson(observer.address().port, body)
  assert.equal(res.status, 200)
  const echoed = await res.text()
  assert.equal(echoed, body.toString('utf8'), 'response must relay byte-for-byte')
  assert.deepEqual(seen[0].body, body, 'upstream must receive the raw body unchanged')
  const [record] = observer.records()
  assert.equal(record.digest, sha256Hex(body))
})

test('B06 url mode relays to the approved loopback endpoint without recording secrets', async t => {
  const upstreamSeen = []
  const echo = createServer((req, res) => {
    const chunks = []
    req.on('data', chunk => chunks.push(chunk))
    req.on('end', () => {
      const raw = Buffer.concat(chunks)
      upstreamSeen.push(raw)
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(raw)
    })
  })
  const port = await listen(echo)
  t.after(async () => {
    await new Promise(resolve => { echo.close(resolve); echo.closeAllConnections() })
  })
  const logs = []
  const observer = createObserver({
    upstream: { url: `http://127.0.0.1:${port}/v1`, apiKey: 'sk-secret-42' },
    log: (event, data) => logs.push({ event, data })
  })
  await observer.listen()
  t.after(() => observer.close())
  const body = Buffer.from(JSON.stringify({
    model: 'edge-model',
    messages: [{ role: 'user', content: 'EDGE-A-TITLE export' }]
  }))
  const res = await postJson(observer.address().port, body)
  assert.equal(res.status, 200)
  const text = await res.text()
  assert.equal(text, body.toString('utf8'))
  assert.deepEqual(upstreamSeen[0], body, 'approved endpoint must receive the raw body unchanged')
  assert.equal(observer.records()[0].digest, sha256Hex(body))
  const serialized = JSON.stringify(observer.records())
  assert.ok(!serialized.includes('sk-secret-42'), 'apiKey must not appear in records')
  assert.ok(!logs.some(entry => JSON.stringify(entry).includes('sk-secret-42')), 'apiKey must not appear in logs')
})

test('B07 streaming response is forwarded incrementally before upstream end', async t => {
  let upstreamEnded = false
  const chunks = [
    'data: {"choices":[{"delta":{"content":"a"}}]}\n\n',
    'data: {"usage":{"prompt_tokens":3,"completion_tokens":2}}\n\n',
    'data: [DONE]\n\n'
  ]
  const handler = async function* () {
    for (const chunk of chunks) {
      yield chunk
      await new Promise(resolve => setTimeout(resolve, 10))
    }
    await new Promise(resolve => setTimeout(resolve, 25))
    upstreamEnded = true
  }
  const observer = createObserver({ upstream: handler })
  await observer.listen()
  t.after(() => observer.close())
  const res = await postJson(observer.address().port, {
    model: 'edge-model',
    messages: [{ role: 'user', content: 'EDGE-A-TITLE' }]
  })
  assert.equal(res.status, 200)
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  const first = await reader.read()
  const firstChunk = decoder.decode(first.value)
  const arrivedBeforeUpstreamEnd = !upstreamEnded
  let bodyText = firstChunk
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    bodyText += decoder.decode(value)
  }
  assert.equal(arrivedBeforeUpstreamEnd, true, 'first chunk must arrive before upstream end')
  assert.match(firstChunk, /^data: /)
  assert.equal(bodyText, chunks.join(''))
  assert.deepEqual(observer.records()[0].usage, { inputTokens: 3, outputTokens: 2 })
})

test('B08 observed replay yields the same normalized envelope as direct send', async t => {
  const seen = []
  const observer = createObserver({ upstream: echoUpstream(seen) })
  await observer.listen()
  t.after(() => observer.close())
  const body = {
    model: 'edge-model',
    messages: [
      { role: 'system', content: 'EDGE-A-TITLE host instructions' },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'CANARY-BODY-TEXT-91 export UTC' },
          { type: 'image_url', image_url: { url: 'data:image/png;base64,AAA' } }
        ]
      },
      { role: 'assistant', tool_calls: [{ id: 'call_a1', type: 'function', function: { name: 'export_utc', arguments: '{}' } }] }
    ],
    tools: [
      { type: 'function', function: { name: 'export_utc', description: 'export' } },
      { type: 'function', function: { name: 'read_schema' } }
    ],
    temperature: 0.2,
    top_p: 0.9,
    stream: true,
    stream_options: { include_usage: true },
    custom_option: { z: 1, a: [3, 2, { y: 1, b: 2 }] }
  }
  const res = await postJson(observer.address().port, body)
  assert.equal(res.status, 200)
  await res.text()
  const direct = normalizeRequest(body)
  const replayed = normalizeRequest(seen[0].body)
  assert.deepEqual(replayed, direct, 'observer replay envelope must match direct send')
  assert.equal(direct.model, 'edge-model')
  assert.deepEqual(direct.messages.map(message => message.role), ['system', 'user', 'assistant'])
  assert.deepEqual(direct.messages[0].contentTypes, ['text'])
  assert.deepEqual(direct.messages[1].contentTypes, ['text', 'image_url'])
  assert.deepEqual(direct.tools, ['export_utc', 'read_schema'])
  assert.deepEqual(Object.keys(direct.options), ['custom_option', 'stream', 'stream_options', 'temperature', 'top_p'])
  assert.deepEqual(Object.keys(direct.options.custom_option), ['a', 'z'])
  assert.deepEqual(direct.options.custom_option.a, [3, 2, { b: 2, y: 1 }])
  const serialized = JSON.stringify(direct)
  assert.ok(!serialized.includes('CANARY-BODY-TEXT-91'), 'envelope must carry part types, not text')
  assert.ok(!serialized.includes('host instructions'), 'envelope must carry part types, not text')
})