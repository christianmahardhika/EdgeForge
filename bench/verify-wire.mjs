// Transport only. Reject every request before inference. Never store prompts or credentials.
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {nativePrompt,sendNativePrompt} from './run-hypothesis-native.mjs'
import {runBehavioral} from './run-hypothesis-behavioral.mjs'
import {MODEL} from './task-catalog.mjs'
import {buildResearchMatrix} from './campaign-matrix.mjs'

const binary=process.argv[2] && resolve(process.argv[2])
if (process.argv[3] && !/^H[1-9]$/.test(process.argv[3])) throw new Error('Expected H1-H9')
const received=[]
const hash = text=>createHash('sha256').update(text).digest('hex')
const server=createServer(async (req,res)=>{
  try {
    let data=''
    for await(const part of req) data+=part
    const {model,messages}=JSON.parse(data)
    if(req.method==='POST' && req.url==='/v1/chat/completions' && model===MODEL) {
      for(const m of messages.filter(m=>m.role==='user')) {
        const text=typeof m.content==='string'?m.content:m.content.map(p=>p.text??'').join('')
        received.push(text)
      }
    }
  } catch { /* never count malformed requests */ }
  res.writeHead(400).end('Offline capture only')
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const endpoint=`http://127.0.0.1:${server.address().port}/v1`
const dir=mkdtempSync(join(tmpdir(),'edgeforge-wire-'))
try {
  const config={permission:'deny',enabled_providers:['wire'],provider:{wire:{npm:'@ai-sdk/openai-compatible',name:'wire',options:{baseURL:endpoint,apiKey:'offline'},models:{[MODEL]:{name:MODEL}}}}}
  writeFileSync(join(dir,'opencode.json'),JSON.stringify(config))
  const env={HOME:dir,USERPROFILE:dir,PATH:process.env.PATH,TMPDIR:dir,TEMP:dir,TMP:dir,OPENCODE_DISABLE_MODELS_FETCH:'true',OPENCODE_DISABLE_AUTOUPDATE:'true',OPENCODE_DISABLE_DEFAULT_PLUGINS:'true'}
  if(process.env.SystemRoot) env.SystemRoot=process.env.SystemRoot
  for(const {h:hypothesis,caseId,arm} of buildResearchMatrix({model:MODEL}).cells) {
    if(hypothesis==='H10' || (process.argv[3] && hypothesis!==process.argv[3])) continue
    const cell={hypothesis,caseId,arm}
    const expected=nativePrompt(cell)
    received.length=0
    await runBehavioral({...cell,endpoint}).then(()=>{throw new Error('capture must reject')},e=>{if(e.message!=='http-400')throw e})
    if(received.length!==1 || received[0]!==expected) throw new Error(`Direct mismatch ${hypothesis}`)
    received.length=0
    if(binary) {
      const [code,signal]=await sendNativePrompt({binary,dir,env,model:`wire/${MODEL}`,cell})
      if(signal || received.length!==1 || received[0]!==expected) throw new Error(`Native mismatch ${hypothesis} ${caseId} exit=${code} signal=${signal} messages=${received.length}`)
    }
    console.log(JSON.stringify({...cell,sha256:hash(expected),direct:true,native:binary?true:null}))
  }
} finally {
  server.close()
  rmSync(dir,{recursive:true,force:true})
}
