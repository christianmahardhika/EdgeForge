# OpenCode V2 Integration

## Verified foundation

OpenCode 2.6.4 loaded EdgeForge from a project plugin configuration. The plugin registers an agent transform and native session hooks without runtime dependencies.

Current hooks:

- `agent.transform`: adds the EdgeForge guide to selected agents.
- `session.context`: resolves the native session ID and injects bounded local context.
- `session.compaction`: persists a deduplicated checkpoint marker.

## Feasibility gate

The full CMP engine must prove that `session.context` can selectively assemble messages before model dispatch while leaving persisted history unchanged. Tests must cover tool-call/tool-result integrity, provider ordering, compaction, reload, and cleanup.

## Important limitation

Adding a note to `event.system` is not equivalent to removing irrelevant task history. Until selective message assembly is verified, EdgeForge should describe its context behavior as bounded context injection, not full CMP navigation.

## Runtime observation

The plugin was observed in OpenCode logs as loaded from `index.mjs`. CLI output does not expose the final system prompt, so prompt content requires a dedicated hook-level or server-level inspection test.
