#!/usr/bin/env node
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {buildResearchMatrix, validateResearchMatrix} from './campaign-matrix.mjs'
import {buildManifest, reconcile, checkpoint} from './run-campaign.mjs'
import {runBehavioral} from './run-hypothesis-behavioral.mjs'
import {CODEX_ENDPOINT,CODEX_MODEL} from './adapters/omniroute-codex.mjs'

export const DEFAULT_ENDPOINT = 'http://127.0.0.1:20129/v1'
export const DEFAULT_STATE = 'bench/out/strata-campaign.json'

export function prepare({model=CODEX_MODEL, replicates=1, budget={tokens:2048, ms:120000}}={}) {
  const matrix = buildResearchMatrix({model, replicates, budget})
  validateResearchMatrix(matrix)
  return buildManifest({cells:matrix.cells, model, budget, suiteVersion:matrix.version})
}

export async function preflight({endpoint=DEFAULT_ENDPOINT, model=CODEX_MODEL}={}) {
  const url = new URL(endpoint)
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port || url.username || url.password) throw new Error('OmniRoute endpoint must be loopback HTTP')
  const headers = process.env.OMNIROUTE_API_KEY ? {authorization:`Bearer ${process.env.OMNIROUTE_API_KEY}`} : {}
  const response = await fetch(`${endpoint}/models`, {headers, signal:AbortSignal.timeout(5000)})
  if (!response.ok) throw new Error(`OmniRoute preflight HTTP ${response.status}`)
  const body = await response.json()
  const models = Array.isArray(body.data) ? body.data.map(x => x.id) : []
  if (!models.includes(model)) throw new Error(`pinned model unavailable: ${model}`)
  return {endpoint, model, models, ready:true}
}

export async function runCampaign({endpoint=DEFAULT_ENDPOINT, manifest, statePath=DEFAULT_STATE, resume=true}={}) {
  if (!manifest?.digest) throw new TypeError('manifest required')
  const previous = resume ? loadState(statePath, manifest.digest) : {records:[]}
  const records = [...previous.records]
  const completed = new Set(records.map(r => JSON.stringify([r.h,r.caseId,r.arm,r.replicate])))
  for (const cell of manifest.cells) {
    const key = JSON.stringify([cell.h,cell.caseId,cell.arm,cell.replicate])
    if (completed.has(key)) continue
    const row = await runBehavioral({endpoint, hypothesis:cell.h, ...cell})
    records.push({ ...row, h:cell.h, suiteVersion:manifest.suiteVersion,
      manifestDigest:manifest.digest, replicate:cell.replicate,
      graderStatus:'UNGRADED' })
    saveState(statePath, manifest, records)
  }
  saveState(statePath, manifest, records)
  return {manifestDigest:manifest.digest, records, state:reconcile(manifest, records)}
}

export function loadState(path, digest) {
  try {
    const state = JSON.parse(readFileSync(path, 'utf8'))
    if (state.manifestDigest !== digest) throw new Error('state manifest mismatch')
    return state
  } catch (error) {
    if (error.code === 'ENOENT') return {records:[]}
    throw error
  }
}
export function saveState(path, manifest, records) {
  mkdirSync(path.replace(/[\\/][^\\/]+$/, ''), {recursive:true})
  checkpoint(path, {manifestDigest:manifest.digest, records, state:reconcile(manifest, records)})
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const command = process.argv[2] ?? 'preflight'
  const endpoint = process.env.STRATA_ENDPOINT ?? DEFAULT_ENDPOINT
  if (command === 'prepare') {
    const manifest = prepare()
    console.log(JSON.stringify(manifest, null, 2))
  } else if (command === 'preflight') {
    console.log(JSON.stringify(await preflight({endpoint}), null, 2))
  } else if (command === 'run') {
    const manifest = prepare()
    console.log(JSON.stringify(await runCampaign({endpoint, manifest}), null, 2))
  } else throw new Error('usage: strata-campaign.mjs prepare|preflight|run')
}
