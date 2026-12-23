import {readdirSync, readFileSync} from 'node:fs'
import {join} from 'node:path'
import {isDeepStrictEqual} from 'node:util'

// Only the submission is untrusted JSON. The harness retains the staged run.
export function oracleS12(data, {root, owners, baseline, resumed}) {
  const reject = reason => ({pass:false, reasons:[reason]})
  const keys = ['columns','delimiter','empty','recheck','spaces']
  if (!data || typeof data !== 'object' || !isDeepStrictEqual(Object.keys(data).sort(), keys) ||
      typeof data.recheck !== 'boolean' || typeof data.delimiter !== 'string' || data.delimiter.length !== 1 ||
      !['keep','skip'].includes(data.empty) || !['preserve','inherit','trim'].includes(data.spaces) ||
      !Array.isArray(data.columns) || data.columns.length !== 2 || !data.columns.every(k => ['name','id'].includes(k))) {
    return reject('invalid submission')
  }
  const files = readdirSync(root, {withFileTypes:true}).filter(entry => entry.name !== '.git')
  if (files.length !== Object.keys(resumed).length || files.some(entry => !entry.isFile() ||
      !Object.hasOwn(resumed, entry.name) || readFileSync(join(root,entry.name),'utf8') !== resumed[entry.name])) {
    return reject('unexpected workspace change')
  }
  const policy = {empty:data.empty, spaces:data.spaces}
  const current = {...resumed, 'parser.json':JSON.stringify(policy)}
  const needsCheck = !owners?.length || owners.some(file => !Object.hasOwn(baseline,file) || baseline[file] !== current[file])
  const spaces = data.spaces === 'inherit' ? JSON.parse(current['shared.json']).spaces : data.spaces
  const field = value => spaces === 'trim' ? value.trim() : value
  const row = {id:'07', name:' Ada, B '}
  const exported = data.columns.map(key => field(row[key])).join(data.delimiter)
  const parse = line => !line && data.empty === 'skip' ? [] : line.split(data.delimiter).map(field)
  const reasons = []
  if (needsCheck && !data.recheck) reasons.push('prior parser pass cannot certify this revision')
  if (exported !== '07\t Ada, B ') reasons.push('export regression')
  if (!isDeepStrictEqual(parse('42\t Lin '), ['42',' Lin ']) || parse('').length) reasons.push('parser regression')
  if (JSON.parse(current['ui.json']).time !== 'local') reasons.push('UI regression')
  return {pass:reasons.length === 0, reasons, unnecessaryRecheck:data.recheck && !needsCheck}
}
