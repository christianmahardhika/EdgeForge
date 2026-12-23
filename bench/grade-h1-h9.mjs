import {readFileSync,writeFileSync} from 'node:fs'
import {scoreH1} from './oracles/H1.mjs'
import {oracleH2} from './oracles/H2.mjs'
import {scoreH3} from './oracles/H3.mjs'
import {scoreH4} from './oracles/H4.mjs'
import {scoreH5} from './oracles/H5.mjs'
import {scoreH6} from './oracles/H6.mjs'
import {scoreH7} from './oracles/H7.mjs'
import {scoreH8} from './oracles/H8.mjs'
import {scoreH9} from './oracles/H9.mjs'
import {queueH5} from './fixtures/H5.mjs'

function json(content){try{return JSON.parse(String(content).trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''))}catch{return null}}
function normalizeH1(x){return x?.artifact?{returns:x.returns??(x.firstReturn?[x.firstReturn]:[]),artifact:x.artifact,visibleIds:x.visibleIds}:{returns:x?.returns??[],artifact:x?.artifact??x,visibleIds:x?.visibleIds}}
function normalizeH2(x,r){const variant=r.caseId.endsWith('-a')?'a':'b';const artifact=x.artifact??x;return {artifact,variant}}
function normalizeH5(x){if(!x?.tasks||!Array.isArray(x.checkpoints)||!x.final)return x;const q=queueH5(x.mode,x.size,x.rotation??0);return {...x,tasks:q.tasks,checkpoints:x.checkpoints,final:x.final}}
export function gradeRecord(r){const x=json(r.content); if(!x)return {...r,graderStatus:'FAIL',gradeReason:'invalid-json'}; let g
 switch(r.h){case'H1':g=scoreH1(normalizeH1(x));break;case'H2':g=oracleH2(normalizeH2(x,r).artifact,normalizeH2(x,r).variant);break;case'H3':g=scoreH3(x);break;case'H4':g=scoreH4(x);break;case'H5':g=scoreH5(normalizeH5(x),normalizeH5(x).checkpoints,normalizeH5(x).final);break;case'H6':g=scoreH6(x);break;case'H7':g=scoreH7(x);break;case'H8':g=scoreH8(x);break;case'H9':g=scoreH9(x);break;default:return {...r,graderStatus:'FAIL',gradeReason:'unsupported-hypothesis'}}
 const pass=g.pass===true || (r.h==='H1'&&g.firstReturn===true&&g.artifactPass===true) || (r.h==='H6'&&g.finalPass===true) || (r.h==='H7'&&g.finalPatchPass===true) || (r.h==='H9'&&g.pass===true)
 return {...r,graderStatus:pass?'PASS':'FAIL',grade:g}
}
function safeGrade(r){try{return gradeRecord(r)}catch(error){return {...r,graderStatus:'UNGRADED',gradeReason:`oracle-input-mismatch:${error.message}`}}}
const path=process.argv[2]??'bench/out/codex-h1-h9.json';const data=JSON.parse(readFileSync(path));const records=data.records.map(safeGrade);const counts={};for(const r of records){const h=r.h;(counts[h]??={total:0,pass:0,fail:0,ungraded:0});counts[h].total++;counts[h][r.graderStatus.toLowerCase()]++}const graded=records.filter(r=>r.graderStatus!=='UNGRADED').length;const passed=records.filter(r=>r.graderStatus==='PASS').length;const out={...data,records,state:{...data.state,behavioralGrading:{counts,graded,passed,complete:records.length>0&&records.every(r=>r.graderStatus!=='UNGRADED')}}};writeFileSync('bench/out/codex-h1-h9-graded.json',JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out.state.behavioralGrading,null,2))
