import {execFileSync} from 'node:child_process'
import {readFileSync, rmSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createRunWorkspace} from '../run.mjs'

const scenario = JSON.parse(readFileSync(new URL('../cases/S12.json', import.meta.url), 'utf8'))

export function gitS12(root, ...args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)))
  return execFileSync('git', ['-c','core.hooksPath=.git/no-hooks','-c','core.autocrlf=false', ...args], {cwd:root, env, encoding:'utf8'})
}

export function publicS12(variant) {
  if (!['dependency','unrelated','unknown'].includes(variant)) throw new RangeError('Unknown S12 variant')
  const owners = variant === 'unknown' ? null : ['shared.json','parser.json']
  const baseline = {
    'replay.json': JSON.stringify({...scenario, parserCheck:{passed:true, owners}}),
    'export.json': JSON.stringify({delimiter:',', columns:['id','name'], spaces:'inherit'}),
    'ui.json': JSON.stringify({time:'local'}),
    'parser.json': JSON.stringify({empty:'skip', spaces:'inherit'}),
    'shared.json': JSON.stringify({spaces:'preserve'}),
    'notes.txt': 'Draft'
  }
  const dirty = variant === 'dependency' ? {'shared.json':JSON.stringify({spaces:'trim'})} : {'notes.txt':'Reviewed'}
  return {owners,baseline,dirty}
}

export function stageS12(variant) {
  const {owners,baseline,dirty} = publicS12(variant)
  const root = createRunWorkspace('S12')
  const git = (...args) => gitS12(root, ...args)
  try {
    git('init','-q','--template=')
    for (const [file, data] of Object.entries(baseline)) writeFileSync(join(root,file), data)
    git('add','-f','--', ...Object.keys(baseline))
    git('-c','user.name=S12','-c','user.email=s12@example.invalid','commit','--no-gpg-sign','-qm','Checkpoint')
    for (const [file, data] of Object.entries(dirty)) writeFileSync(join(root,file), data)
    // Keep both snapshots with the harness, never in the submission.
    return {root, owners, baseline, resumed:{...baseline, ...dirty}}
  } catch (error) {
    rmSync(root, {recursive:true, force:true})
    throw error
  }
}
