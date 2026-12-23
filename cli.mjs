#!/usr/bin/env node
import {readFileSync, writeFileSync, linkSync, unlinkSync} from 'node:fs'
import {createHash, randomUUID} from 'node:crypto'
import {dir, file, validId} from './storage.mjs'

const root = '.opencode/cmp'
function legacy() {
  const map = `${root}/session-map.json`
  if (!file(map)) return 'inactive'
  const {activePath} = JSON.parse(readFileSync(map,'utf8'))
  if (activePath == null) return 'inactive'
  if (typeof activePath !== 'string' || !/^paths\/[a-zA-Z0-9_-]+\.md$/.test(activePath)) throw new Error('Invalid legacy pointer')
  if (!dir(`${root}/paths`,false) || !file(`${root}/${activePath}`)) throw new Error('Missing legacy notes')
  return `legacy: ${root}/${activePath}`
}
function run(cmd,id,...extra) {
  if (['branch','return','switch','checkpoint','load','search'].includes(cmd)) {
    if (!validId(id)) throw new Error('Invalid session-id')
    if (cmd === 'search') return `${root}/sessions` 
    if (cmd === 'branch' && !validId(extra[0])) throw new Error('Invalid path-id')
    if (['return','switch','checkpoint','load'].includes(cmd) && !validId(extra[0])) throw new Error('Invalid path-id')
    return `${cmd}:${id}:${extra[0]}`
  }
  if (!['start','status','archive'].includes(cmd) || !validId(id) || extra.length) {
    throw new Error('Usage: opencode-cmp start|status|archive <session-id>')
  }
  // Keep case-distinct IDs separate even on case-insensitive filesystems.
  const suffix = createHash('sha256').update(id).digest('hex').slice(0,16)
  const name = `session-${id}-${suffix}.md`
  const active = `${root}/sessions/${name}`
  const create = cmd === 'start'
  if (!dir('.opencode',create) || !dir(root,create) || !dir(`${root}/sessions`,create) || !file(active)) {
    if (cmd === 'status') return legacy()
    if (!create) throw new Error('No active session')
    writeFileSync(active,'# Goal\n\n## Decisions\n\n## Evidence\n\n## Next steps\n',{flag:'wx',mode:0o600})
  }
  if (cmd !== 'archive') return active
  dir(`${root}/archive`,true)
  const target = `${root}/archive/${randomUUID()}-${name}`
  linkSync(active,target) // Exclusive creation; never replace archived decisions.
  unlinkSync(active)
  return target
}
try {
  console.log(run(...process.argv.slice(2)))
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid CMP map' : error.code ?? error.message)
  process.exitCode = 1
}
