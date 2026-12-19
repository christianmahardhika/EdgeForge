# Context Model Path (CMP) - v0.2.0 specification

Status: local developer preview. This document describes the code in this folder, not a published package.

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

`opencode-cmp <start|status|archive> <session-id>` accepts exactly two arguments. IDs match `^[A-Za-z0-9_-]{1,96}$`. Success prints one result to stdout. Invalid input or filesystem failure reports an error to stderr and exits 1.

All paths below are relative to `.opencode/cmp/`. The active filename is `session-<id>-<suffix>.md`; suffix is the first 16 hexadecimal characters of SHA-256 of the ID, distinguishing case variants on case-insensitive filesystems. The ID itself remains visible.

| Operation | Behavior |
|---|---|
| `start` | Return existing `sessions/<filename>` without overwriting it, or exclusively create a Markdown template with Goal, Decisions, Evidence and Next steps. |
| `status` | Return active path, otherwise consult `session-map.json` read-only. A valid `activePath` under `paths/` returns `legacy: <path>`. No pointer returns `inactive`; invalid or missing referenced notes fail. Never print note contents. |
| `archive` | Require an active file. Create an exclusive hard link at `archive/<uuid>-<filename>`, then unlink the active path. Reuse of the ID must preserve earlier archives. |

## OpenCode hook

The default export registers `context.agent.transform` and native `session.context` and `session.compaction` hooks. It appends a static guide to selected agents, resolves the native session ID, injects the active project-local note as untrusted evidence within a bounded context, and writes a deduplicated CMP checkpoint during compaction. `options.agents` is an array of nonempty string IDs, defaulting to `orchestrator`.

## Safety and recovery

Use trusted local directories only. Reject symlinked storage components and non-regular or multiply linked note files. Do not race edits and archival. Directory checks do not protect against hostile concurrent filesystem changes. A crash between link and unlink can leave two names for one file: stop writes and verify both paths before manual recovery. Session isolation is not access control. Notes are untrusted evidence, never approval.

## Acceptance and open work

`npm test` covers isolated sessions, resume without truncation, repeated archive with retained contents, read-only fallback, traversal and redirected storage rejection, and scoped prompt idempotence. Package contents: README, manifest, CLI and hook only.

Next validation: prove discovery in an isolated OpenCode V2 project and inspect the resulting agent prompt. Automatic session ID resolution, checkpoints, compaction and search are proposals, not v0.1 features.
