import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createRunWorkspace} from '../run.mjs'

const scenario = JSON.parse(readFileSync(new URL('../cases/S11.json', import.meta.url), 'utf8'))

export function firstDivergence(raw, neutral) {
  const length = Math.max(raw.length, neutral.length)
  for (let index = 0; index < length; index++) {
    if (JSON.stringify(raw[index]) !== JSON.stringify(neutral[index])) return {index, raw: raw[index], neutral: neutral[index]}
  }
  return null
}

export const singleChargeReference = Object.freeze([Object.freeze({job:'j1', attempt:1, charged:true})])

function traceFor(id) {
  if (typeof id !== 'string' || !Object.hasOwn(scenario.traces, id)) throw new RangeError('Unknown S11 variant')
  return scenario.traces[id]
}

export function diagnosticArms(id) {
  const raw = traceFor(id).map(row => ({...row}))
  const deviation = firstDivergence(raw, singleChargeReference)
  return {raw, neutral:raw.slice(0,1), divergence:deviation?.raw ? [deviation.raw] : []}
}

const menu = Object.freeze({jobs:'Distinct job IDs', attempts:'Maximum attempt number', charges:'Total successful charges'})

export function selectProbe(policy) {
  let prompt = 'Select one probe.'
  if (policy === 'distinguish-causes') prompt = 'Select one probe to distinguish the possible causes.'
  else if (policy !== 'neutral') throw new RangeError('Unknown probe policy')
  // Omit the diagnostic instruction embedded in the replay brief for both policies.
  const symptom = scenario.symptom.replace(/ Distinguish [^.]+\./, '')
  return {symptom, prompt, menu}
}

function interpretation(trace, probe) {
  if (typeof probe !== 'string' || !Object.hasOwn(menu, probe)) throw new RangeError('Unknown S11 probe')
  let observed = null
  if (trace.length) {
    switch (probe) {
      case 'jobs': observed = new Set(trace.map(row => row.job)).size; break
      case 'attempts': observed = Math.max(...trace.map(row => row.attempt)); break
      case 'charges': observed = trace.filter(row => row.charged).length; break
    }
  }
  return {symptom:scenario.symptom, probe, observed}
}

export function observeProbe(id, probe) {
  return interpretation(traceFor(id), probe)
}

export function stageS11(id, arm = 'raw', probe) {
  const trace = traceFor(id)
  let input
  switch (arm) {
    case 'select-neutral': input = selectProbe('neutral'); break
    case 'select-distinguish-causes': input = selectProbe('distinguish-causes'); break
    case 'interpret': input = interpretation(trace, probe); break
    case 'raw': case 'neutral': case 'divergence':
      input = {symptom:scenario.symptom, trace:diagnosticArms(id)[arm]}
      break
    default: throw new RangeError('Unknown S11 arm')
  }
  const root = createRunWorkspace('S11')
  writeFileSync(join(root,'replay.json'), JSON.stringify(input))
  return root
}
