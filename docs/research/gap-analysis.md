# EdgeForge and CMP Gap Analysis

## Evidence boundary

This document separates the source paper's design from EdgeForge's verified implementation. The available paper excerpt proposes the CMP architecture and says empirical evaluation is future work. Later social-media posts report experiments by the author; those results are not independently reproduced here.

## Capability matrix

| Capability | EdgeForge v0.2.0 | CMP design |
|---|---:|---:|
| Project-local persistence | Verified | Compatible |
| Native session identification | Verified | Required |
| Bounded context injection | Verified | Compatible |
| Structured waypoint | Not implemented | Required |
| Multiple task paths | Not implemented | Required |
| Hierarchical session graph | Not implemented | Required |
| Navigable session map | Not implemented | Required |
| Four-state lifecycle | Not implemented | Required |
| Boundary classification | Not implemented | Required |
| Selective rehydration | Not implemented | Required |
| Ancestor promotion | Not implemented | Required |
| Subtree-safe eviction | Not implemented | Required |
| Atomic compact-then-load swap | Not implemented | Required |
| Agent navigation tools | Not implemented | Proposed integration |
| Return-fidelity benchmark | Not implemented | Proposed evaluation |

## Architectural difference

Current EdgeForge is approximately:

```text
one session -> one active Markdown note
```

A CMP engine must become:

```text
one session -> session graph -> task paths -> waypoints and tails
```

## Priority gap

The most important missing capability is **selective outgoing context control**. Appending a note to the assembled context does not solve cross-task contamination if irrelevant messages remain in the request. Before implementing a full graph, EdgeForge must prove that OpenCode V2 permits safe message assembly changes without corrupting persisted history or provider-required tool pairs.

## Required feasibility tests

1. Map incoming messages to paths without relying on private OpenCode databases.
2. Remove irrelevant path messages from a model request only.
3. Preserve tool-call/tool-result integrity.
4. Restore a previous path with waypoint-first, tail-bounded context.
5. Interoperate with native compaction without replacing useful summaries.
6. Keep the operation atomic from the model's perspective.
