import {createHash,randomUUID} from 'node:crypto'
import {reconcile,checkpoint} from './run-campaign.mjs'
import {driverDefinitions} from './driver-registry.mjs'
export function sanitizeEvidence(row){const keys=['runId','manifestDigest','suiteVersion','h','caseId','arm','replicate','model','status','inputTokens','outputTokens','ms','outcome','graderStatus'];return Object.fromEntries(keys.filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]))}
export function executeCell(manifest,cell,runner){if(!manifest.cells.some(x=>JSON.stringify(x)===JSON.stringify(cell)))throw new Error('cell-not-in-manifest');if(!driverDefinitions()[cell.h])throw new Error('driver-missing');if(typeof runner!=='function')throw new TypeError('runner-required');const result=runner(cell);return sanitizeEvidence({...result,runId:result.runId??randomUUID(),manifestDigest:manifest.digest,suiteVersion:manifest.suiteVersion,h:cell.h,caseId:cell.caseId,arm:cell.arm,replicate:cell.replicate,model:manifest.model})}
export function campaignState(manifest,records){const r=reconcile(manifest,records);return {...r,terminal:r.complete?'COMPLETE':'INCOMPLETE',next:r.missing[0]??null}}
export function saveCampaignState(path,manifest,records){checkpoint(path,{manifestDigest:manifest.digest,records:records.map(sanitizeEvidence),state:campaignState(manifest,records)})}
