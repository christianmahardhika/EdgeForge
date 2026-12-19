import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import plugin from './index.mjs'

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
  await plugin.setup({options:{agents:[]},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, f)=>{if(name==='context') callback=f}},location:{directory:cwd}})
  const event={sessionID:'ses_A',agent:'custom',system:[],messages:[],tools:{},options:{}}
  await callback(event)
  assert.match(event.system[0].text,/Ship feature/)
  assert.ok(event.system[0].text.length <= 2048)
})
test('plugin registers compaction hook for checkpoint compatibility', async () => {
  const calls=[]
  await plugin.setup({options:{agents:[]},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, callback)=>calls.push(name)},location:{directory:'project'}})
  assert.deepEqual(calls, ['context','compaction'])
})
test('plugin persists compaction checkpoint in the active note', async t => {
  const {cwd,run}=fixture(t)
  const active=run('start','ses_A')
  writeFileSync(join(cwd,active),'# Goal\n\nShip feature\n')
  let compact
  await plugin.setup({options:{agents:[]},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, callback)=>{if(name==='compaction') compact=callback}},location:{directory:cwd}})
  const event={sessionID:'ses_A',messages:[],system:[],options:{}}
  await compact(event)
  assert.match(readFileSync(join(cwd,active),'utf8'), /CMP Checkpoint/) 
})
test('plugin prioritizes goal and next steps under context budget', async t => {
  const {cwd,run}=fixture(t)
  const active=run('start','ses_A')
  writeFileSync(join(cwd,active), `# Goal\n\nImportant goal\n\n## Decisions\n\n${'old '.repeat(700)}\n\n## Next steps\n\nImportant next\n`)
  let callback
  await plugin.setup({options:{agents:[]},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, f)=>{if(name==='context') callback=f}},location:{directory:cwd}})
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
  await plugin.setup({options:{agents:[]},agent:{transform:()=>Promise.resolve()},session:{hook:async (name, f)=>{if(name==='compaction') callback=f}},location:{directory:cwd}})
  const event={sessionID:'ses_A',messages:[],system:[],options:{}}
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
  assert.equal(agent.system.split('opencode-cmp status').length,2)
})
