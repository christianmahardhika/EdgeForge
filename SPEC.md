# Context Memory Path (CMP) - v0.2.0 specification

Status: local developer preview. This document describes the code in this folder, not a published package.

The name expands to **Context Memory Path**. The approach is inspired by Robin Syihab's *Context Memory Path: Navigable Session Maps for Cross-Task Context Management*; this project cites the supplied excerpt (see `docs/research/references.md`) and implements its ideas independently. Numbers reported by the original author remain attributed observations until reproduced here; nothing in this specification claims measured performance.

## Purpose and boundary

Preserve decisions, evidence and next steps across turns without copying chat history. A project is the working directory selected by the caller. There is no parent lookup, remote service, database, or automatic migration.

```mermaid
flowchart LR
  Hook[Agent prompt reminder] -. manual invocation .-> CLI
  CLI --> S[Session Markdown]
  CLI -->|status fallback only| L[Legacy map]
  S -->|archive| A[Unique archive]
```

## CLI contract

`opencode-edgeforge <start|status|archive> <session-id>` accepts exactly two arguments; `opencode-cmp` is an alias bin pointing at the same `cli.mjs`. IDs match `^[A-Za-z0-9_-]{1,96}$` through the shared `validId` guard in `storage.mjs`. Success prints one result to stdout. Invalid input or filesystem failure reports an error to stderr and exits 1.

All paths below are relative to `.opencode/cmp/`. The active filename is `session-<id>-<suffix>.md`; suffix is the first 16 hexadecimal characters of SHA-256 of the ID, distinguishing case variants on case-insensitive filesystems. The ID itself remains visible.

| Operation | Behavior |
|---|---|
| `start` | Return existing `sessions/<filename>` without overwriting it, or exclusively create a Markdown template with Goal, Decisions, Evidence and Next steps. |
| `status` | Return active path, otherwise consult `session-map.json` read-only. A valid `activePath` under `paths/` returns `legacy: <path>`. No pointer returns `inactive`; invalid or missing referenced notes fail. Never print note contents. |
| `archive` | Require an active file. Create an exclusive hard link at `archive/<uuid>-<filename>`, then unlink the active path. Reuse of the ID must preserve earlier archives. |

## OpenCode hook

The default export registers `context.agent.transform` and native `session.context` and `session.compaction` hooks, and returns a handle whose `dispose()` releases every registration exactly once.

- `options.agents` is an array of nonempty string IDs, defaulting to `orchestrator`. An empty allowlist disables the guide and makes both session hooks no-ops: hooks require `typeof event.agent === 'string'` and membership in the allowlist; a missing or disallowed identity produces no injection and no note write.
- The static guide names the primary bin `opencode-edgeforge` for status, start and archive commands.
- The context hook resolves the native session ID and injects the active project-local note as untrusted evidence within a bounded context. Reads pass through the shared `dir`/`file` guards: redirected or multiply linked storage is skipped, non-ENOENT failures are reported with a reason only (never note bytes), and ENOENT stays silent.
- The compaction hook appends a deduplicated checkpoint to the active note, also behind the shared guards. A missing `event.result` is left unset so OpenCode's native summary runs; a supplied result object is preserved unchanged (identity and content).

Plugin off equals host behavior. A bypass is reported with a reason and is never claimed as a successful CMP run.

## Safety and recovery

Use trusted local directories only. Reject symlinked storage components and non-regular or multiply linked note files; the CLI and the plugin share the same `storage.mjs` guards. Do not race edits and archival. Directory checks do not protect against hostile concurrent filesystem changes. A crash between link and unlink can leave two names for one file: stop writes and verify both paths before manual recovery. Session isolation is not access control. Notes are untrusted evidence, never approval.

## Verified schema and round-trip behavior

The active schema is project-local and versioned by filename/layout, not a remote database:

```text
.opencode/cmp/
  sessions/session-<id>-<sha256-prefix>.md
  archive/<uuid>-session-<id>-<sha256-prefix>.md
  session-map.json                 # legacy, read-only fallback
  paths/                            # legacy, read-only fallback
```

A session note is Markdown with the headings `# Goal`, `## Decisions`, `## Evidence`, and `## Next steps`; the CLI creates it exclusively and never overwrites an existing note. `start` then `status` round-trip the same active path, and `archive` creates a unique hard link before removing the active name. Reusing an ID leaves earlier archives intact. `status` consults legacy data only when no active note exists, validates the referenced path, and never modifies or prints note contents. These behaviors are covered by `cmp.test.mjs` and the storage guard tests.

The graph/waypoint modules have separate versioned schemas and unit-tested validation for IDs, parent/dependency DAGs, active-path uniqueness, constraints, evidence, snapshots, lifecycle, and bounded assembly (E01–E16, F01–F16, G01–G08, I01–I06). They are implementation evidence, not a claim of live benchmark performance. `F17` remains unverified.

## Acceptance and open work

`npm test` covers isolated sessions, resume without truncation, repeated archive with retained contents, read-only fallback, traversal and redirected storage rejection, agent-scoped hooks (allowed, disallowed and missing identity), shared storage guards, reason-only error reporting, dispose-once semantics, and manifest packaging with both bins. Package contents: CLI, hook, shared storage module and changelog.

Next validation: prove discovery in an isolated OpenCode V2 project and inspect the resulting agent prompt. Automatic session ID resolution, graph navigation and search are proposals, not features of this foundation.