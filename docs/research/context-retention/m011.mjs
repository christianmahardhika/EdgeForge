import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const {projectRequest}=await import(pathToFileURL(process.cwd()+'/src/project.mjs'))
let seed=7021
function rand(){seed=seed*16807%2147483647;return seed}
const zones=['Asia/Tokyo','Europe/Paris','UTC','Asia/Jakarta']
function shuffle(a){for(let i=a.length-1;i>0;i--){let j=rand()%(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
shuffle(zones)
for(let k=0;k<4;k++){
 const paths=['Export','UI'].map((title,i)=>({id:['A','B'][i],title,state:i?'archived':'full',messageIds:[]}))
 const messages=[],late=k>=2,first=k%2
 function add(i,m){const id=`m${messages.length}`;paths[i].messageIds.push(id);messages.push({id,...m})}
 for(const p of [first,1-first]){
  const title=paths[p].title
  add(p,{role:'user',content:`${title}: use timezone ${zones[(k+p)%4]}. Schema change required: ${Boolean((k===1||k===2)^p)}.`})
  for(let i=0;i<4;i++){
   const id=`c${p}${i}`
   add(p,{role:'assistant',content:null,tool_calls:[{id,type:'function',function:{name:'read',arguments:JSON.stringify({task:title,index:i})}}]})
   add(p,{role:'tool',tool_call_id:id,content:`${title} `+(i===(late?3:0)?`audit_id=${rand().toString(36).toUpperCase()}`:'ok')+' '+'log '.repeat(64)})
  }
 }
 const next='Resume Export. Call record_zone once with the exact Export timezone, schema_change boolean and Export audit_id. Use UNKNOWN for missing strings. No explanation.'
 add(0,{role:'user',content:next})
 const raw={messages},before=JSON.stringify(raw),goal=messages.find(m=>m.content?.startsWith('Export:')).content,evidence=messages.find(m=>m.content?.startsWith('Export audit_id=')).content.split(' ').slice(0,2).join(' ')
 const expected={timezone:zones[k],schema_change:k===1||k===2,audit_id:evidence.split('=')[1]}
 for(const arm of shuffle(['raw','M','G','E','GE','GEN'])){
  const note=[arm.includes('G')&&goal,arm.includes('E')&&evidence,arm.includes('N')&&'Next: submit the Export record via record_zone.'].filter(Boolean).join(' ')
  const result=projectRequest(raw,{active:'A',paths,waypoints:note?{A:note}:{}});assert.equal(result.bypass,null)
  const q=structuredClone(arm==='raw'?raw:result.request)
  if(arm!=='raw')for(const m of q.messages.filter(m=>m.role==='tool').slice(0,-2))m.content='[omitted]'
  assert.equal(JSON.stringify(raw),before);assert.equal(JSON.stringify(q).includes(expected.audit_id),late||arm.includes('E')||arm==='raw');assert.equal(q.messages.at(-1).content,next)
  assert.deepEqual(q.messages.flatMap(m=>m.tool_calls?.map(c=>c.id)??[]),q.messages.filter(m=>m.role==='tool').map(m=>m.tool_call_id))
  console.log(JSON.stringify({k,arm,late,first,expected,messages:q.messages.map(({id,...m})=>m)}))
 }
}
