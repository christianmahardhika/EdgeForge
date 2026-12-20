import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, symlinkSync, linkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import plugin from './index.mjs'
import {validId, dir, file} from './storage.mjs'

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'cmp-'))
  t.after(() => rmSync(cwd, {recursive:true, force:true}))
  const run = (cmd, id, status=0) => {
    const r = spawnSync(process.execPath, [fileURLToPath(new URL('./cli.mjs', import.meta.url)), cmd, id], {cwd,encoding:'utf8'})
    assert.equal(r.status, status, r.stderr)
    return r.stdout.trim()
  }
  return {cwd, run, root:join(cwd,'.opencode','cmp')}
}
test('session isolation, resume and archive without overwrite', t => {
  const {run,cwd} = fixture(t)
  const a = run('start','ses_A')
  writeFileSync(join(cwd,a),'decision')
  assert.equal(run('start','ses_A'), a)
  assert.notEqual(run('start','ses_B'), a)
  const archive = run('archive','ses_A')
  assert.equal(readFileSync(join(cwd,archive),'utf8'),'decision')
  assert.equal(run('status','ses_A'),'inactive')
  assert.match(run('status','ses_B'),/ses_B/)
  const next = run('start','ses_A')
  writeFileSync(join(cwd,next),'second')
  const second = run('archive','ses_A')
  assert.notEqual(second, archive)
  assert.equal(readFileSync(join(cwd,second),'utf8'),'second')
  assert.equal(readFileSync(join(cwd,archive),'utf8'),'decision')
})
test('legacy pointer is read-only, not injected', t => {
  const {root, run} = fixture(t)
  mkdirSync(join(root,'paths'),{recursive:true})
  writeFileSync(join(root,'paths','old.md'),'private')
  const map=join(root,'session-map.json')
  const raw=JSON.stringify({activePath:'paths/old.md'})
  writeFileSync(map,raw)
  assert.equal(run('status','ses_X'),'legacy: .opencode/cmp/paths/old.md')
  run('start','ses_X')
  assert.equal(readFileSync(map,'utf8'),raw)
  writeFileSync(map,JSON.stringify({activePath:'paths/../../other.md'}))
  run('status','ses_Z',1)
})
test('reject traversal and redirected store', t => {
  const {cwd,run} = fixture(t)
  run('start','../escape',1)
  symlinkSync(cwd,join(cwd,'.opencode'),'junction')
  run('start','ses_A',1)
})
test('plugin resolves session context and injects bounded note', async () => {
  const calls=[]
  const agent={system:'existing'}
  await plugin.setup({options:{agents:['custom']},agent:{transform:f=>{
    const draft={get:id=>id==='custom'?agent:null,update:(id,f)=>f(agent)}
    f(draft)
    return Promise.resolve()
  }},session:{hook:async (name, callback) => calls.push({name, callback})},location:{directory:'project'}})
  assert.deepEqual(calls.map(call=>call.name), ['context','compaction'])
  const event={sessionID:'ses_A',agent:'custom',system:[],messages:[],tools:{},options:{}}
  await calls[0].callback(event)
  assert.equal(event.system.length, 1)
  assert.match(event.system[0].text, /session ID/)
})
test('plugin includes active CMP note within context budget', async t => {
  const {cwd,run}=fixture(t)
  const active=run('start','ses_A')
  writeFileSync(join(cwd,active),'# Goal\n\nShip feature\n\n## Next steps\nTest it\n')
  let callback
  await plugin.setup({options:{agents:['custom']},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, f)=>{if(name==='context') callback=f}},location:{directory:cwd}})
  const event={sessionID:'ses_A',agent:'custom',system:[],messages:[],tools:{},options:{}}
  await callback(event)
  assert.match(event.system[0].text,/Ship feature/)
  assert.ok(event.system[0].text.length <= 2048)
})
test('plugin registers compaction hook for checkpoint compatibility', async () => {
  const calls=[]
  await plugin.setup({options:{agents:['custom']},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, callback)=>calls.push(name)},location:{directory:'project'}})
  assert.deepEqual(calls, ['context','compaction'])
})
test('plugin persists compaction checkpoint in the active note', async t => {
  const {cwd,run}=fixture(t)
  const active=run('start','ses_A')
  writeFileSync(join(cwd,active),'# Goal\n\nShip feature\n')
  let compact
  await plugin.setup({options:{agents:['custom']},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, callback)=>{if(name==='compaction') compact=callback}},location:{directory:cwd}})
  const event={sessionID:'ses_A',agent:'custom',messages:[],system:[],options:{}}
  await compact(event)
  assert.match(readFileSync(join(cwd,active),'utf8'), /CMP Checkpoint/) 
})
test('plugin prioritizes goal and next steps under context budget', async t => {
  const {cwd,run}=fixture(t)
  const active=run('start','ses_A')
  writeFileSync(join(cwd,active), `# Goal\n\nImportant goal\n\n## Decisions\n\n${'old '.repeat(700)}\n\n## Next steps\n\nImportant next\n`)
  let callback
  await plugin.setup({options:{agents:['custom']},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, f)=>{if(name==='context') callback=f}},location:{directory:cwd}})
  const event={sessionID:'ses_A',agent:'custom',system:[],messages:[],tools:{},options:{}}
  await callback(event)
  assert.match(event.system[0].text,/Important goal/)
  assert.match(event.system[0].text,/Important next/)
  assert.ok(event.system[0].text.length <= 2048)
})
test('plugin does not duplicate identical checkpoints', async t => {
  const {cwd,run}=fixture(t)
  const active=run('start','ses_A')
  let callback
  await plugin.setup({options:{agents:['custom']},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, f)=>{if(name==='compaction') callback=f}},location:{directory:cwd}})
  const event={sessionID:'ses_A',agent:'custom',messages:[],system:[],options:{}}
  await callback(event); await callback(event)
  const content=readFileSync(join(cwd,active),'utf8')
  assert.equal(content.split('## CMP Checkpoint').length,2)
})
test('plugin awaits native transform registration', async () => {
  const agent={system:'existing'}
  let hook
  let settled = false
  await plugin.setup({options:{agents:['custom']},agent:{transform:f=>{
    hook=f
    return new Promise(resolve => setTimeout(() => { settled = true; resolve() }, 5))
  }}})
  assert.equal(settled, true)
  const draft={get:id=>id==='custom'?agent:null,update:(id,f)=>{assert.equal(id,'custom');f(agent)}}
  hook(draft); hook(draft)
  assert.match(agent.system,/^existing/)
  assert.equal(agent.system.split('opencode-edgeforge status').length,2)
})
test('C01 compaction hook leaves a missing result unset so the native summary runs', async t => {
  const {cwd,run}=fixture(t)
  const active=run('start','ses_A')
  writeFileSync(join(cwd,active),'# Goal\n\nShip feature\n')
  let compact
  await plugin.setup({options:{agents:['custom']},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, callback)=>{if(name==='compaction') compact=callback}},location:{directory:cwd}})
  const event={sessionID:'ses_A',agent:'custom',messages:[],system:[],options:{}}
  await compact(event)
  assert.equal(event.result,undefined)
  assert.match(readFileSync(join(cwd,active),'utf8'),/CMP Checkpoint/)
})
test('C02 compaction hook preserves a supplied result by identity and content', async () => {
  let compact
  await plugin.setup({options:{agents:['custom']},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, callback)=>{if(name==='compaction') compact=callback}},location:{directory:'project'}})
  const supplied={summary:'native summary',lastCutoff:3}
  const event={sessionID:'ses_A',agent:'custom',messages:[],system:[],options:{}}
  event.result=supplied
  await compact(event)
  assert.equal(event.result,supplied)
  assert.deepEqual(event.result,{summary:'native summary',lastCutoff:3})
})
test('C04 empty agents allowlist leaves the agent system unchanged', async () => {
  const agent={system:'existing'}
  await plugin.setup({options:{agents:[]},agent:{transform:f=>{
    const draft={get:id=>id==='custom'?agent:null,update:(id,f)=>f(agent)}
    f(draft)
    return Promise.resolve()
  }},session:{hook:async (name, callback)=>{}},location:{directory:'project'}})
  assert.equal(agent.system,'existing')
})
test('C05 context hook skips an agent outside the allowlist', async t => {
  const {cwd}=fixture(t)
  let callback
  await plugin.setup({options:{agents:['custom']},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, f)=>{if(name==='context') callback=f}},location:{directory:cwd}})
  const event={sessionID:'ses_A',agent:'other',system:[],messages:[],tools:{},options:{}}
  await callback(event)
  assert.equal(event.system.length,0)
})
test('C06 compaction hook skips an agent outside the allowlist', async t => {
  const {cwd,run}=fixture(t)
  const active=run('start','ses_A')
  writeFileSync(join(cwd,active),'# Goal\n\nShip feature\n')
  let compact
  await plugin.setup({options:{agents:['custom']},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, f)=>{if(name==='compaction') compact=f}},location:{directory:cwd}})
  const event={sessionID:'ses_A',agent:'other',messages:[],system:[],options:{}}
  await compact(event)
  assert.doesNotMatch(readFileSync(join(cwd,active),'utf8'),/CMP Checkpoint/)
})
test('C07 hooks skip when the agent identity is missing', async t => {
  const {cwd,run}=fixture(t)
  const active=run('start','ses_A')
  writeFileSync(join(cwd,active),'# Goal\n\nShip feature\n')
  let contextCallback,compact
  await plugin.setup({options:{agents:['custom']},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, f)=>{if(name==='context') contextCallback=f;if(name==='compaction') compact=f}},location:{directory:cwd}})
  const contextEvent={sessionID:'ses_A',system:[],messages:[],tools:{},options:{}}
  await contextCallback(contextEvent)
  assert.equal(contextEvent.system.length,0)
  const compactEvent={sessionID:'ses_A',messages:[],system:[],options:{}}
  await compact(compactEvent)
  assert.doesNotMatch(readFileSync(join(cwd,active),'utf8'),/CMP Checkpoint/)
})
test('C18 every registration is disposed exactly once across reloads', async () => {
  for (let round=0;round<2;round++) {
    const disposed=[]
    const agent={system:'existing'}
    const handle=await plugin.setup({options:{agents:['custom']},agent:{transform:f=>{
      f({get:id=>id==='custom'?agent:null,update:(id,f)=>f(agent)})
      return Promise.resolve({dispose:async()=>{disposed.push('transform')}})
    }},session:{hook:async name=>({dispose:async()=>{disposed.push(name)}})},location:{directory:'project'}})
    await handle.dispose()
    assert.deepEqual(disposed.slice().sort(),['compaction','context','transform'])
  }
})
test('C08 storage id validator rejects traversal and long ids', () => {
  assert.equal(validId('ses_A'), true)
  assert.equal(validId('a'.repeat(96)), true)
  assert.equal(validId('../escape'), false)
  assert.equal(validId('a'.repeat(97)), false)
  assert.equal(validId(''), false)
  assert.equal(validId('ses A'), false)
  assert.equal(validId('ses.A'), false)
  assert.equal(validId(undefined), false)
  assert.equal(validId(5), false)
})
test('C09 storage dir check rejects redirected parents', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'cmp-'))
  t.after(() => rmSync(cwd, {recursive:true, force:true}))
  const outside = mkdtempSync(join(tmpdir(), 'cmp-outside-'))
  t.after(() => rmSync(outside, {recursive:true, force:true}))
  assert.equal(dir(join(cwd,'fresh'), true), true)
  assert.equal(dir(join(cwd,'fresh'), false), true)
  assert.equal(dir(join(cwd,'missing'), false), false)
  symlinkSync(outside, join(cwd,'linked'), 'junction')
  assert.throws(() => dir(join(cwd,'linked'), false), /Unsafe CMP directory/)
  assert.throws(() => dir(join(cwd,'linked'), true), /Unsafe CMP directory/)
})
test('C10 storage file check rejects symlink and multiply linked paths', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'cmp-'))
  t.after(() => rmSync(cwd, {recursive:true, force:true}))
  writeFileSync(join(cwd,'real.md'),'x')
  assert.equal(file(join(cwd,'real.md')), true)
  assert.equal(file(join(cwd,'missing.md')), false)
  mkdirSync(join(cwd,'dirpath'))
  symlinkSync(join(cwd,'dirpath'), join(cwd,'asfile'), 'junction')
  assert.throws(() => file(join(cwd,'asfile')), /Unsafe or multiply linked CMP file/)
  linkSync(join(cwd,'real.md'), join(cwd,'hard.md'))
  assert.throws(() => file(join(cwd,'hard.md')), /Unsafe or multiply linked CMP file/)
})
test('C13 note read rejects redirected storage', async t => {
  const cwd = mkdtempSync(join(tmpdir(), 'cmp-'))
  t.after(() => rmSync(cwd, {recursive:true, force:true}))
  const outside = mkdtempSync(join(tmpdir(), 'cmp-outside-'))
  t.after(() => rmSync(outside, {recursive:true, force:true}))
  const suffix = createHash('sha256').update('ses_A').digest('hex').slice(0,16)
  mkdirSync(join(outside,'cmp','sessions'), {recursive:true})
  writeFileSync(join(outside,'cmp','sessions',`session-ses_A-${suffix}.md`), '# Goal\n\nREDIRECTED-SECRET\n')
  symlinkSync(outside, join(cwd,'.opencode'), 'junction')
  let callback
  await plugin.setup({options:{agents:['custom']},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, f)=>{if(name==='context') callback=f}},location:{directory:cwd}})
  const event={sessionID:'ses_A',agent:'custom',system:[],messages:[],tools:{},options:{}}
  await callback(event)
  assert.equal(event.system.length, 1)
  assert.match(event.system[0].text, /session ID/)
  assert.doesNotMatch(event.system[0].text, /REDIRECTED-SECRET/)
})
test('C14 checkpoint append rejects redirected storage', async t => {
  const cwd = mkdtempSync(join(tmpdir(), 'cmp-'))
  t.after(() => rmSync(cwd, {recursive:true, force:true}))
  const outside = mkdtempSync(join(tmpdir(), 'cmp-outside-'))
  t.after(() => rmSync(outside, {recursive:true, force:true}))
  const suffix = createHash('sha256').update('ses_A').digest('hex').slice(0,16)
  const note1 = `session-ses_A-${suffix}.md`
  writeFileSync(join(outside, note1), 'SENTINEL')
  mkdirSync(join(cwd,'.opencode','cmp'), {recursive:true})
  symlinkSync(outside, join(cwd,'.opencode','cmp','sessions'), 'junction')
  let compact
  await plugin.setup({options:{agents:['custom']},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, f)=>{if(name==='compaction') compact=f}},location:{directory:cwd}})
  const event={sessionID:'ses_A',agent:'custom',messages:[],system:[],options:{}}
  await compact(event)
  assert.equal(readFileSync(join(outside,note1),'utf8'), 'SENTINEL')
})
test('C15 non-ENOENT storage error is reported with reason only', async t => {
  const {cwd,run}=fixture(t)
  const active=run('start','ses_A')
  writeFileSync(join(cwd,active),'# Goal\n\nSECRET-NOTE-BYTES\n')
  linkSync(join(cwd,active), join(cwd,'dupe.md'))
  const lines=[]
  const original=console.error
  console.error=(...args)=>{lines.push(args.join(' '))}
  t.after(()=>{console.error=original})
  let callback
  await plugin.setup({options:{agents:['custom']},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, f)=>{if(name==='context') callback=f}},location:{directory:cwd}})
  const event={sessionID:'ses_A',agent:'custom',system:[],messages:[],tools:{},options:{}}
  await callback(event)
  assert.ok(lines.length>=1)
  assert.match(lines.join('\n'), /Unsafe or multiply linked CMP file/)
  assert.doesNotMatch(lines.join('\n'), /SECRET-NOTE-BYTES/)
  assert.doesNotMatch(event.system[0].text, /SECRET-NOTE-BYTES/)
})
test('C12/C16 manifest ships shared storage and both bins', () => {
  const manifest = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
  assert.ok(manifest.files.includes('storage.mjs'))
  assert.equal(manifest.bin['opencode-edgeforge'], './cli.mjs')
  assert.equal(manifest.bin['opencode-cmp'], './cli.mjs')
})

const projectionFixture = () => ({
  active: 'A',
  paths: [
    {id: 'A', title: 'Export', state: 'full', messageIds: ['m1', 'm2', 'm3', 'm5']},
    {id: 'B', title: 'Docs', state: 'preserved', messageIds: ['m4']}
  ],
  waypoints: {A: {goal: 'UTC export', next: 'run tests'}}
})
const projectionMessages = () => [
  {role: 'user', content: 'A-UTC requirement', id: 'm1'},
  {role: 'assistant', content: null, tool_calls: [{id: 'c1', type: 'function', function: {name: 'read_tz', arguments: '{}'}}], id: 'm2'},
  {role: 'tool', tool_call_id: 'c1', content: 'A-DETAIL-TZ', id: 'm3'},
  {role: 'user', content: 'B-TZ detour', id: 'm4'},
  {role: 'user', content: 'CURRENT-REQUEST', id: 'm5'}
]

test('D12 default-off leaves the context hook output in the pre-D12 shape', async () => {
  let callback
  await plugin.setup({options:{agents:['custom']},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, f)=>{if(name==='context') callback=f}},location:{directory:'project'}})
  const messages = projectionMessages()
  const event={sessionID:'ses_A',agent:'custom',system:[],messages,tools:{},options:{}}
  await callback(event)
  // Pre-D12 shape: the session note is injected and nothing else changes.
  assert.equal(event.system.length, 1)
  assert.match(event.system[0].text, /session ID/)
  assert.equal(event.messages, messages)
  assert.deepEqual(event.messages, projectionMessages())
})

test('D12 opt-in projection applies for allowed agents only', async () => {
  let callback
  await plugin.setup({options:{agents:['custom'],projection:{binding:projectionFixture()}},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, f)=>{if(name==='context') callback=f}},location:{directory:'project'}})
  const allowedEvent={sessionID:'ses_A',agent:'custom',system:[],messages:projectionMessages(),tools:{},options:{}}
  await callback(allowedEvent)
  const serialized = JSON.stringify(allowedEvent.messages)
  assert.match(serialized, /\[CMP map\]/)
  assert.match(serialized, /CMP waypoint A/) 
  assert.match(serialized, /UTC export/)
  assert.match(serialized, /A-UTC requirement/)
  assert.doesNotMatch(serialized, /B-TZ detour/)
  assert.equal(allowedEvent.messages[allowedEvent.messages.length - 1].content, 'CURRENT-REQUEST')
  assert.ok(allowedEvent.system.some(part => /session ID/.test(part.text)))
  // A disallowed agent keeps the untouched event shape.
  const otherEvent={sessionID:'ses_A',agent:'other',system:[],messages:projectionMessages(),tools:{},options:{}}
  await callback(otherEvent)
  assert.equal(otherEvent.system.length, 0)
  assert.deepEqual(otherEvent.messages, projectionMessages())
})

test('D12 projection bypass leaves the event untouched and logs the reason', async () => {
  const binding = projectionFixture()
  binding.paths[0].messageIds = ['m1', 'm2', 'm3'] // m5 becomes unmapped
  const lines=[]
  const original=console.error
  console.error=(...args)=>{lines.push(args.join(' '))}
  try {
    let callback
    await plugin.setup({options:{agents:['custom'],projection:{binding}},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, f)=>{if(name==='context') callback=f}},location:{directory:'project'}})
    const messages = projectionMessages()
    const event={sessionID:'ses_A',agent:'custom',system:[],messages,tools:{},options:{}}
    await callback(event)
    assert.deepEqual(event.messages, projectionMessages())
    assert.ok(lines.some(line => /unmapped-id:m5/.test(line)), lines.join('\n'))
  } finally {
    console.error=original
  }
})

test('D12 a malformed projection option is rejected at setup', async () => {
  await assert.rejects(plugin.setup({options:{agents:['custom'],projection:true},agent:{transform:()=>Promise.resolve()},session:{hook:async()=>{}},location:{directory:'project'}}), /projection/)
  await assert.rejects(plugin.setup({options:{agents:['custom'],projection:{}},agent:{transform:()=>Promise.resolve()},session:{hook:async()=>{}},location:{directory:'project'}}), /projection/)
})
