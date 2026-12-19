#!/usr/bin/env node
import {lstatSync, mkdirSync, readFileSync, writeFileSync, linkSync, unlinkSync} from 'node:fs'
import {createHash, randomUUID} from 'node:crypto'

const root = '.opencode/cmp'
const stat = path => lstatSync(path, {throwIfNoEntry:false})
function dir(path, create) {
  if (!stat(path) && create) mkdirSync(path, {mode:0o700})
  const s = stat(path)
  if (s && !s.isDirectory()) throw new Error('Unsafe CMP directory')
  return !!s
}
function file(path) {
  const s = stat(path)
  if (s && (!s.isFile() || s.nlink !== 1)) throw new Error('Unsafe or multiply linked CMP file')
  return !!s
}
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
  if (!['start','status','archive'].includes(cmd) || !id || !/^[A-Za-z0-9_-]{1,96}$/.test(id) || extra.length) {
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
