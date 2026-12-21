import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,renameSync,mkdirSync,existsSync} from 'node:fs'
export const CAMPAIGN_VERSION='h1-h10-v1'
export function digest(v){return createHash('sha256').update(JSON.stringify(v)).digest('hex')}
export function buildManifest({cells,model,budget,suiteVersion=CAMPAIGN_VERSION}={}){if(!Array.isArray(cells)||!cells.length||typeof model!=='string'||!budget)throw new TypeError('invalid campaign manifest');const seen=new Set();for(const c of cells){const k=[suiteVersion,model,c.h,c.caseId,c.arm,c.replicate].join('|');if(seen.has(k))throw new RangeError('duplicate campaign cell');seen.add(k)}return Object.freeze({suiteVersion,model,cells:cells.map(c=>({...c})),budget,digest:digest({suiteVersion,model,cells,budget})})}

export function reconcile(m,records=[]) {
  const key = r => JSON.stringify([r.suiteVersion,r.model,r.h,r.caseId,r.arm,r.replicate])
  const planned = c => key({...c,suiteVersion:m.suiteVersion,model:m.model})
  const expected = new Set(m.cells.map(planned))
  const measured = new Map(), duplicates=[], invalid=[]
  for (const r of records) {
    if (!r || !expected.has(key(r)) || r.manifestDigest !== m.digest ||
        ![r.inputTokens,r.outputTokens].every(n => Number.isSafeInteger(n) && n>=0)) {
      invalid.push(r)
      continue
    }
    if (measured.has(key(r))) duplicates.push(r)
    else measured.set(key(r),r)
  }
  const missing=m.cells.filter(c=>!measured.has(planned(c)))
  const ungraded=m.cells.filter(c=>{
    const r=measured.get(planned(c))
    return r && (r.status !== 'measured' || !['PASS','FAIL'].includes(r.graderStatus) ||
      !Number.isFinite(r.ms) || r.ms<0 || !r.runId || !r.outcome)
  })
  const complete=!missing.length && !ungraded.length && !duplicates.length && !invalid.length
  return {scheduled:m.cells.length,executed:measured.size,missing,ungraded,duplicates,invalid,complete}
}
export function checkpoint(path,state){mkdirSync(path.replace(/[\\/][^\\/]+$/,''),{recursive:true});const tmp=path+'.tmp';writeFileSync(tmp,JSON.stringify(state)+'\n');renameSync(tmp,path)}
export function loadCheckpoint(path){return existsSync(path)?JSON.parse(readFileSync(path,'utf8')):{records:[],cursor:0}}
export function launchGate({manifest,approvedDigest,backend='http://127.0.0.1:8080/v1',forwarding=false}={}) {
  if (!manifest || !approvedDigest || manifest.digest !== approvedDigest || buildManifest(manifest).digest !== approvedDigest) {
    throw new Error('manifest-digest-mismatch')
  }
  const url = new URL(backend)
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port || url.username || url.password) throw new Error('non-loopback')
  if (forwarding) throw new Error('forwarding-not-allowed')
  return true
}
