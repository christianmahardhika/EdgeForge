// Portable research checks, not a model benchmark. Run from any directory.
import {spawnSync} from 'node:child_process'
import {readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {offlineControls} from './offline-controls.mjs'
import {auditLaunch} from './launch-audit.mjs'
import {prepareNativeMatrix} from './run-hypothesis-native.mjs'

const cwd = fileURLToPath(new URL('..', import.meta.url))
const tests = readdirSync(new URL('.', import.meta.url), {recursive:true})
  .filter(path => path.endsWith('.test.mjs') && path !== 'tokenizer.test.mjs')
  .sort().map(path => `bench/${path}`)
if (!tests.length) throw new Error('No benchmark tests found')
const audit = await auditLaunch()
if (!audit.integrity) throw new Error(audit.registry.errors.join(', '))
const controls = prepareNativeMatrix()
for (const args of [['--test',...tests], ['docs/research/context-retention/verify.mjs']]) {
  const result = spawnSync(process.execPath,args,{cwd,stdio:'inherit'})
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
console.log(JSON.stringify({mode:'offline',testFiles:tests.length,excluded:['bench/tokenizer.test.mjs (requires pinned external files)'],
  hypotheses:Object.keys(audit.registry.drivers).length,plannedCells:audit.matrixCells,nativeControls:controls.length,
  mechanisms:offlineControls(),nativeStatus:'BLOCKED',liveCalls:0,manifestDigest:audit.manifestDigest}))
