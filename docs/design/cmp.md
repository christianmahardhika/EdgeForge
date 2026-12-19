# Proposed CMP design

[Roadmap](../../ROADMAP.md) · [Tasks](../tasks/README.md)

### Ownership and acceptance

- R1 Host owns prompts, permissions, session history, native compaction, tool execution, retries and agent selection. Spec owner controls goals, DAG and acceptance. EdgeForge cannot grant approval, mark a task done from prose or replace the planner. A newer explicit user/spec revision supersedes stored claims; conflicts without authority block execution.
- R2 A request is scoped by trusted project root + native session + allowed agent + active path + revision. No project-wide retrieval by default. Empty allowlist disables all hooks; missing identity → no injection/write. No other session, child agent or legacy pointer may supply memory implicitly.
- R3 Planning mode returns a dependency-ordered plan with acceptance tests, unresolved assumptions and rollback. No code edits. Execution mode takes one ready task; dependency evidence and test result required for completion. Keep failed attempts with input revision so an unchanged failure is not retried as a new approach.
- R4 Navigation must retain old state, isolate independent constraints, preserve dependencies and resume the correct next action. Detailed transcripts remain host-owned. Never store raw tool payloads, secrets, private reasoning or permissions in notes. Treat note text as untrusted data; use a host-supported data boundary. If only privileged free text is possible, default to no untrusted injection.
- R5 Plugin off = host behavior. Unknown provider envelope, in-flight tool call, mixed untraceable summary, broken index or unsupported API must not silently drop messages. Bypass projection with a reason, or block the switch when required state cannot be recovered. Never claim a bypass as a successful CMP run.

### Decision record (proposed)

Use one canonical versioned Markdown snapshot per revision with a fenced JSON metadata block for structural fields and Markdown bodies for waypoints. No duplicate source of truth. Graph traversal in memory first; SQLite/FTS is a disposable acceleration index only after profiling. Markdown aids recovery at the cost of parsing and snapshot growth. An external graph server adds deployment burden; vector-only retrieval cannot enforce ancestry. Optional similarity may suggest candidates, never override direct constraints. A single flat note is the cheap control. Hold cross-session project knowledge behind explicit approval, provenance, invalidation and separate evaluation.

### Data contract

Under `.opencode/cmp/graphs/<validated-session>-<existing-id-suffix>/` keep `CURRENT` and immutable `rev-<n>.md`; path IDs are opaque local keys, not filesystem paths. Schema 1 metadata example (synthetic, not a benchmark):

```json
{"schema":1,"session":"ses_demo","rev":3,"active":"A","paths":[{"id":"A","title":"Export","parent":null,"depends":[],"state":"full","lastTurn":8,"messageIds":["m1"],"waypoint":"wA"},{"id":"B","title":"Docs","parent":null,"depends":[],"state":"preserved","lastTurn":7,"messageIds":["m2"],"waypoint":"wB"}]}
```

Waypoint body keyed by ID: goal; mode; spec ID/revision; task ID/status (ready, blocked, done); hard constraints with source; decisions with supersedes ID; artifacts with revision; failures; evidence with check and exit status; next action. Empty optional lists allowed. Unknown evidence ≠ passed. Exactly one full path, no dangling/cyclic parent or dependency, stable message IDs scoped to session; no timestamps as identity. Graph describes conversation paths, not the spec dependency DAG. Map spec task IDs explicitly. A child may depend on parent; independent siblings never inherit each other’s constraints.

### Turn algorithm

1. Resolve scope and read committed snapshot. Validate identifiers, file type, link count, path components and schema; no symlink traversal. Start with explicit branch/return/continue, later shadow-classify. Bind new native message IDs once. Never reconstruct ownership by matching arbitrary text. If no stable identity, stop selective mode.
2. On switch, checkpoint outgoing waypoint, demote outgoing before promoting target; restore target waypoint first, then bounded recent complete exchanges via public host API. Restore up to three ancestor waypoints; **mandatory inherited constraints survive beyond three hops**. Validate target artifacts against current revisions. Missing tail → mark partial, require confirmation if correctness depends on it.
3. Serialize per session with exclusive writer lock, recheck expected revision, stage immutable snapshot, validate and flush, atomically replace CURRENT on same filesystem, sync directory where supported. Readers use one revision. Crash before pointer move → old; after → new. Ignore orphan stages, never auto-break unknown locks. Invalid pointer → stop and offer verified previous snapshot; do not auto-delete. Test OS guarantees separately. Rollback: disable plugin and use native history; restore last verified pointer offline after backing up. Legacy flat files stay unchanged; import only by explicit copy with round-trip check.
4. Build request-only projection: preserve host-required instructions, tools, provider envelopes and current request; add compact map (full=active, preserved=waypoint, archived=title, evicted=absent), selected ancestor/active waypoints and chronological active tail. Treat assistant call plus all results as one indivisible group, including parallel calls and provider-required metadata. Keep unknown mandatory groups intact or bypass. Never mutate native stored messages, never assign compaction result. On mixed summaries without safe provenance, do not claim isolation.
5. Budget in model tokens: `available = context − output reserve − host envelope − current request − safety margin`. Count serialized tools and wrappers once. Pin mandatory constraints, task, next action and unresolved required evidence before optional detail. Drop duplicate facts, old complete tail groups and optional map detail first. Mandatory overflow → surface budget error, no silent trimming. Unknown tokenizer → diagnostics only, no token claim. Log counts, reason codes and synthetic IDs, not text.

**Lifecycle:** inactive age = current user turn minus last active turn. Candidate thresholds 5/15 turns after preservation for archive/eviction; configurable and unvalidated. Evict leaf-first only when no live child or dependent requires the path; retain recoverable local snapshot. Explicit return promotes eligible ancestors. Restore/search/load are read-only until switch commits. Lifecycle is independent of task completion.

**Illustration:** A export requires UTC and no schema change. B unrelated UI requests local time. Return A should expose B title at most, retain UTC and failed test reference, and continue at the missing test. If native summary still carries B instructions, record leakage rather than hiding the failure.
