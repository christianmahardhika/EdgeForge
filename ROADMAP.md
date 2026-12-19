# EdgeForge Roadmap

EdgeForge is an independent, local-first implementation of Context Memory Path (CMP) ideas for OpenCode. The roadmap separates verified behavior from design proposals.

## Status vocabulary

- **Implemented**: present in the codebase.
- **Verified**: covered by tests or observed in an OpenCode runtime.
- **Experimental**: implemented, but not yet validated across providers/models.
- **Planned**: design work not yet implemented.

## v0.2.0 — Current foundation

- [x] Zero runtime dependencies.
- [x] Project-local Markdown storage.
- [x] Session-isolated CLI notes.
- [x] Native OpenCode V2 plugin discovery verified on OpenCode 2.6.4.
- [x] Native session context hook using `sessionID`.
- [x] Bounded note injection with Goal/Next steps prioritization.
- [x] Deduplicated compaction checkpoint marker.
- [x] Legacy CLI/storage compatibility.
- [x] Documentation and attribution foundation.

## v0.2.1 — Foundation repair

- [ ] Replace the static compaction result with non-destructive checkpoint integration.
- [ ] Reuse CLI filesystem safety checks from plugin storage operations.
- [ ] Apply `options.agents` consistently to agent transforms and session behavior.
- [ ] Preserve the `opencode-cmp` CLI alias while making `opencode-edgeforge` primary.
- [ ] Add explicit plugin cleanup and reload integration coverage.
- [ ] Add an attribution and terminology test/checklist.

## v0.3.0 — Native context control

- [ ] Inspect actual outgoing model context in an isolated OpenCode runtime.
- [ ] Prove selective message assembly without modifying persisted session history.
- [ ] Preserve valid tool-call/tool-result pairs during filtering.
- [ ] Measure context reduction rather than only measuring injected text.
- [ ] Define provider-specific compatibility limits.

## v0.4.0 — Session graph

- [ ] Store a hierarchical graph of task paths inside each session.
- [ ] Define stable path IDs, parent/dependency relations, active path, and statuses.
- [ ] Render a compact navigable session map.
- [ ] Keep v0.2 flat notes readable and recoverable.

## v0.5.0 — Waypoint engine

- [ ] Define structured, interface-preserving waypoints.
- [ ] Capture goals, artifacts, decisions, constraints, failures, evidence, and next actions.
- [ ] Rehydrate a waypoint before loading detailed history.
- [ ] Add human-readable Markdown and machine-readable metadata where useful.

## v0.6.0 — Memory lifecycle

- [ ] Implement `full`, `preserved`, `archived`, and `evicted` states.
- [ ] Implement inactivity decay with configurable turn-based thresholds.
- [ ] Enforce leaf-first/subtree-safe eviction.
- [ ] Relocate evicted state to a recoverable local store; never silently delete it.

## v0.7.0 — Navigation

- [ ] Add explicit branch, return, switch, checkpoint, load, search, and restore operations.
- [ ] Implement bounded ancestor promotion with a default horizon of three hops.
- [ ] Implement atomic compact-then-load context swaps.
- [ ] Add safe recovery after interrupted swaps.

## v0.8.0 — Boundary detection

- [ ] Define `continue`, `return`, `dependent branch`, and `independent branch` decisions.
- [ ] Start with deterministic lexical heuristics and explicit navigation.
- [ ] Make embedding similarity and lightweight classifiers optional.
- [ ] Avoid speculative path switching when confidence is low.

## v0.9.0 — Context optimization

- [ ] Add model-aware context budgets and output reserves.
- [ ] Track context contamination, token usage, latency, and return fidelity.
- [ ] Compare full history, sliding window, native compaction, and CMP.
- [ ] Keep a conservative default for small local models.

## v1.0.0 — Stable CMP engine

- [ ] Complete compatibility, recovery, security, and migration documentation.
- [ ] Publish reproducible benchmark scenarios and results.
- [ ] Define stable storage and plugin contracts.
- [ ] Release only capabilities supported by observed evidence.

## Future research

CMP is cross-task context management and can compose with within-task execution frameworks such as ATG-inspired task decomposition, Context-Folding, and evidence-based verification. These are intentionally outside the core CMP milestones until path navigation and context control are proven.
