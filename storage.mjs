// storage.mjs
// Shared zero-dependency storage guards for the EdgeForge CLI and plugin.
// Semantics are identical to the original cli.mjs helpers: lstat-based
// checks, no symlink traversal, and a single-link requirement for notes.
import {lstatSync, mkdirSync} from 'node:fs'

const stat = path => lstatSync(path, {throwIfNoEntry:false})

// Session IDs are opaque local keys: ASCII word characters, 1-96 long.
export function validId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,96}$/.test(id)
}

// Returns true when the path exists as a directory. Creates it (mode 0o700)
// when asked. Throws for any existing non-directory, including symlinks and
// junctions, so redirected parents are rejected instead of followed.
export function dir(path, create) {
  if (!stat(path) && create) mkdirSync(path, {mode:0o700})
  const s = stat(path)
  if (s && !s.isDirectory()) throw new Error('Unsafe CMP directory')
  return !!s
}

// Returns true when the path exists as a regular file with exactly one link.
// Throws for symlinks, directories and multiply linked (hard linked) files.
export function file(path) {
  const s = stat(path)
  if (s && (!s.isFile() || s.nlink !== 1)) throw new Error('Unsafe or multiply linked CMP file')
  return !!s
}