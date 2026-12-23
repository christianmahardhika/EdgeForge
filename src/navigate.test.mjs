import test from 'node:test'
import assert from 'node:assert/strict'
import {branch,createIndependent,switchPath,checkpoint,loadTail,searchTitles} from './navigate.mjs'
const base=()=>({active:'A',paths:[{id:'A',title:'Export',state:'full',parent:null,depends:[],messageIds:[],waypoint:'A'}]})
test('H11 dependent child links parent',()=>assert.equal(branch(base(),'B').graph.paths[1].parent,'A'))
test('H12 independent branch has no parent',()=>assert.equal(createIndependent(base(),'B','Docs').graph.paths[1].parent,null))
test('H13 switch keeps one full path',()=>{const r=switchPath({...base(),paths:[...base().paths,{id:'B',title:'B',state:'preserved',parent:null}]},'B');assert.equal(r.graph.paths.filter(p=>p.state==='full').length,1)})
test('H14 checkpoint and H15 bounded tail',()=>{assert.ok(checkpoint(base()).revisionDigest);assert.equal(loadTail([{id:'1'},{id:'2'},{id:'3'},{id:'4'}],['1','2','3','4'],3).partial,true)})
test('H16 searches current graph only',()=>assert.equal(searchTitles(base(),'Docs').length,0))
test('H17 pending tool group blocks switch',()=>assert.equal(switchPath(base(),'A',{pendingToolGroup:true}).reason,'pending-tool-group'))
