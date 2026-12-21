import {randomUUID} from 'node:crypto'
import {createS11LoopbackRunner} from './run-s11-loopback.mjs'

export const H7_POLICIES = Object.freeze(['neutral','distinguish-causes'])
export function buildH7Record({variant='a', policy='neutral', probe='jobs', observed=null, model}={}) {
  if (!['a','b'].includes(variant) || !H7_POLICIES.includes(policy) || !['jobs','attempts','charges'].includes(probe)) throw new RangeError('invalid H7 record')
  return {runId:randomUUID(), caseId:'S11', variant, policy, probe, observed, model, status:'measured'}
}
export function createH7Runner(options={}) {
  const s11=createS11LoopbackRunner(options)
  return {run(variant, policy, probe='jobs') { const record=buildH7Record({variant,policy,probe,model:options.model}); return {...record, arm: s11.run(variant, 'raw').arm} }}
}
