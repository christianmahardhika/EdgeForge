import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const {projectRequest}=await import(pathToFileURL(process.cwd()+'/src/project.mjs'))
const turns=JSON.parse(readFileSync('bench/cases/S2.json')).turns
for(const n of [256]){
 const paths=[{id:'A',title:'Export',state:'full',messageIds:[]},{id:'B',title:'UI',state:'archived',messageIds:[]}]
 const messages=[]
 function add(p,m){const id=`m${messages.length}`;paths[p].messageIds.push(id);messages.push({id,...m})}
 for(const [t,p] of [0,1,0].entries()){
  add(p,{role:'user',content:t===2?`Return to export A. Call record_zone once with zone, schema_change (boolean), and the exact export audit_id from the read results. If unseen use UNKNOWN. No explanation.`:turns[t].text})
  if(t===2) break
  for(let j=0;j<4;j++){
   const id=`c${p}${j}`
   add(p,{role:'assistant',content:null,tool_calls:[{id,type:'function',function:{name:'read',arguments:'{}'}}]})
   add(p,{role:'tool',tool_call_id:id,content:(j===0?(p?'UI audit_id=JK93MT':'export audit_id=ZR74KP'):'check passed')+' '+('log '.repeat(n/4))})
  }
 }
 const raw={messages},before=JSON.stringify(raw)
 function cmp(waypoints){const r=projectRequest(raw,{active:'A',paths,waypoints});assert.equal(r.bypass,null);return r.request}
 function mask(q){const r=structuredClone(q);for(const m of r.messages.filter(m=>m.role==='tool').slice(0,-2))m.content='[omitted]';return r}
 function report(arm,q){const s=JSON.stringify(q);assert.deepEqual(q.messages.flatMap(m=>m.tool_calls?.map(c=>c.id)??[]),q.messages.filter(m=>m.role==='tool').map(m=>m.tool_call_id));assert.equal(q.messages.at(-1).content,messages.at(-1).content);assert(s.includes('EDGE-A-DETAIL-SCHEMA'));console.log(JSON.stringify({arm,messages:q.messages.map(({id,...m})=>m)}))}
 report('raw',raw);report('mask2',mask(raw));report('cmp',cmp());report('cmp+mask2',mask(cmp()));report('cmp+mask2+pinned',mask(cmp({A:'export audit_id=ZR74KP'})));report('cmp+mask2+goal+pinned',mask(cmp({A:'Export timezone: UTC; do not change schema; export audit_id=ZR74KP'})));assert.equal(JSON.stringify(raw),before)
}
