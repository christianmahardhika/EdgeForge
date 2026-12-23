// bench/probe.mjs
// Read-only observation plugin for the native differential runtime lane (B15).
//
// Structure mirrors the frozen v0.2 plugin (commit 5905977:index.mjs) so that
// hook behaviour is attributable to the host API, not to probe shape:
//   export default { id, async setup(context) } -> reads context.options,
//   registers session hooks, returns { dispose }.
//
// It mutates nothing. It appends one JSONL line per hook firing to
// context.options.outFile, so the harness can compare persisted ids against the
// HTTP API response ids (B15 mechanism a vs b) and observe compaction event
// ownership (hasResult at hook time, B14).
//
// Zero dependencies. Node >= 22. ESM.
import { appendFileSync } from 'node:fs'

export default {
  id: 'bench-probe',
  async setup(context) {
    const outFile = context.options?.outFile
    const record = (line) => {
      if (typeof outFile !== 'string' || !outFile) return
      try { appendFileSync(outFile, `${JSON.stringify(line)}\n`) } catch { /* read-only best effort */ }
    }
    if (!context.session?.hook) return { dispose: async () => {} }
    const sessionRegistration = await context.session.hook('context', event => {
      record({
        kind: 'context',
        at: new Date().toISOString(),
        sessionID: event.sessionID,
        agent: event.agent,
        eventKeys: Object.keys(event),
        systemParts: Array.isArray(event.system) ? event.system.length : null,
        tools: Array.isArray(event.tools) ? event.tools.length : null,
        messages: Array.isArray(event.messages)
          ? event.messages.map(message => ({
              id: message?.id ?? null,
              role: message?.role ?? null,
              // D-lane addition (additive): envelope shape per message — the
              // field allowlist of src/project.mjs is what the projection
              // validates live (LN-014 risk), so record field keys and the
              // content kind. Existing keys are unchanged.
              fields: message && typeof message === 'object' ? Object.keys(message) : null,
              contentKind: message
                ? (typeof message.content === 'string' ? 'string'
                  : Array.isArray(message.content) ? 'array'
                  : message.content === null ? 'null'
                  : message.content === undefined ? 'undefined' : typeof message.content)
                : null
            }))
          : null
      })
    })
    const compactionRegistration = await context.session.hook('compaction', event => {
      record({
        kind: 'compaction',
        at: new Date().toISOString(),
        sessionID: event.sessionID,
        agent: event.agent,
        eventKeys: Object.keys(event),
        hasResult: Boolean(event.result),
        resultKeys: event.result && typeof event.result === 'object' ? Object.keys(event.result) : null,
        messages: Array.isArray(event.messages) ? event.messages.length : null
      })
    })
    return {
      dispose: async () => {
        await compactionRegistration?.dispose?.()
        await sessionRegistration?.dispose?.()
      }
    }
  }
}