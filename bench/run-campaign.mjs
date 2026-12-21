import {createHash} from 'node:crypto'
import {readFileSync, writeFileSync, renameSync, mkdirSync, existsSync} from 'node:fs'
import {join} from 'node:path'

export const CAMPAIGN_VERSION='h1-h10-v1'
export function digest(value){return createHash('sha256').update(JSON.stringify(value)).digest('hex')}
export function buildManifest({cells, model, budget, suiteVersion=CAMPAIGN_VERSION}={}){
 if(!Array.isArray(cells)||cells.length===0||typeof model!=='string'||!budget) throw new TypeError('invalid campaign manifest')
 const seen=new Set(); for(const cell of cells){const key=[suiteVersion,model,cell.h,cell.caseId,cell.arm,cell.replicate].join('|');if(seen.has(key))throw new RangeError('duplicate campaign cell');seen.add(key)}
 return Object.freeze({suiteVersion,model,cells:cells.map(x=>({...x})),budget,digest:digest({suiteVersion,model,cells,budget})})
}
export function reconcile(manifest, records=[]){
 const expected=new Map(manifest.cells.map(c=>[[manifest.suiteVersion,manifest.model,c.h,c.caseId,c.arm,c.replicate].join('|'),c]))
 const measured=new Map(); const duplicates=[]; const invalid=[]
 for(const row of records){const key=[row.suiteVersion,row.model,row.h,row.caseId,row.arm,row.replicate].join('|');if(!expected.has(key)||row.manifestDigest!==manifest.digest||!Number.isSafeInteger(row.inputTokens)||!Number.isSafeInteger(row.outputTokens)){invalid.push(row);continue}if(measured.has(key))duplicates.push(row);else measured.set(key,row)}
 return {scheduled:manifest.cells.length,executed:measured.size,missing:manifest.cells.filter(c=>!measured.has([manifest.suiteVersion,manifest.model,c.h,c.caseId,c.arm,c.replicate].join('|'))),duplicates,invalid,complete:measured.size===manifest.cells.length&&duplicates.length===0&&invalid.length===0}
}
export function checkpoint(path, state){mkdirSync(join(path,'..'),{recursive:true});const temp=`${path}.tmp`;writeFileSync(temp,JSON.stringify(state)+'\n');renameSync(temp,path)}
export function loadCheckpoint(path){return existsSync(path)?JSON.parse(readFileSync(path,'utf8')):{records:[],cursor:0}}

if(import.meta.url===`file://${process.argv[1]?.replaceAll('\\','/')}`){console.error('Campaign driver requires a reviewed manifest and explicit launch approval; no implicit launch.');process.exitCode=2}
