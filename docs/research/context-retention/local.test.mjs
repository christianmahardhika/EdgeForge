import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtempSync, readFileSync, rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'

const run = promisify(execFile)
const script = fileURLToPath(new URL('local.mjs', import.meta.url))

test('local replay isolates grader data, grades exact calls and stops on missing telemetry or fallback', async t => {
  const cwd = mkdtempSync(join(tmpdir(), 'cmp-replay-'))
  t.after(() => rmSync(cwd, {recursive:true, force:true}))
  const requests = []
  const model = 'tiny'
  const reply = {model, usage:{prompt_tokens:100, completion_tokens:8}, choices:[{message:{content:'PRIVATE', tool_calls:[]}}]}
  const server = createServer(async (req,res) => {
    let text = ''
    for await (const part of req) text += part
    if (req.method === 'POST') requests.push(JSON.parse(text))
    res.end(JSON.stringify(req.url === '/v1/models' ? {data:[{id:model}]} : reply))
  })
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
  t.after(() => server.close())
  const invoke = async (...args) => JSON.parse((await run(process.execPath,[script,...args,String(server.address().port)],{cwd})).stdout)
  assert.equal((await invoke('check')).models[0],model)
  const blocked = reason => error => error.code===1 && JSON.parse(error.stdout).reason===reason
  await assert.rejects(invoke('run','missing','0','E'), blocked('model-unavailable'))
  assert.equal(requests.length,0)
  const {stdout} = await run(process.execPath,[join(script,'..','m011.mjs')])
  const fixture = stdout.trim().split(/\r?\n/).map(JSON.parse).find(f=>f.k===0 && f.arm==='E')
  const call = {type:'function',function:{name:'record_zone',arguments:JSON.stringify(fixture.expected)}}
  reply.choices[0].message.tool_calls = [call]
  const row = await invoke('run',model,'0','E')
  assert.equal(row.pass,true)
  assert.equal(row.visible,true)
  assert.deepEqual(requests[0].messages,fixture.messages)
  assert.deepEqual(Object.keys(requests[0]).sort(),['max_tokens','messages','model','stream','temperature','tools'])
  reply.choices[0].message.tool_calls.push(call)
  assert.equal((await invoke('run',model,'0','M')).pass,false)
  delete reply.usage
  await assert.rejects(invoke('run',model,'0','M'), blocked('missing-usage'))
  reply.model = 'other'
  await assert.rejects(invoke('run',model,'0','M'), blocked('model-mismatch'))
  const log = readFileSync(join(cwd,'bench/out/local-m011.jsonl'),'utf8')
  assert.doesNotMatch(log,/PRIVATE|audit_id|Asia|Export/)
  assert.equal(log.trim().split('\n').length,5)
})
