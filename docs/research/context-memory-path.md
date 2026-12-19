# Context Memory Path

## Source

EdgeForge is inspired by **Context Memory Path: Navigable Session Maps for Cross-Task Context Management**, by Robin Syihab. The original announcement describes CMP as a training-free way to preserve agent memory while optimizing context usage, without RAG or retraining.

- Author: Robin Syihab
- Original announcement: https://x.com/anvie/status/2077623353083662658
- Author: https://x.com/anvie

EdgeForge is an independent implementation for OpenCode. It is not affiliated with or endorsed by the original author.

## Core problem

Long assistant sessions interleave unrelated or loosely related tasks. A linear transcript keeps completed-task residue in every later request. Full-history context grows until latency, reliability, or the model's effective reasoning quality degrades. A sliding window reduces cost but destroys the ability to return to an earlier task. A single monolithic summary blurs task boundaries and working state.

## CMP model

CMP represents a session as a hierarchical graph of task paths. A compact navigable map remains visible while detailed trajectories are selectively loaded.

- A **path** is a task or dependent branch.
- A **waypoint** is an interface-preserving structured summary of a path.
- A **session map** exposes task identity, hierarchy, and memory state.
- **Rehydration** restores a selected path and a bounded recent tail.
- **Eviction** removes a path from active context but relocates it to an external store rather than deleting it.

## Path lifecycle

| State | Context representation |
|---|---|
| `full` | Active transcript |
| `preserved` | Waypoint |
| `archived` | Title only |
| `evicted` | Not in context; recoverable through a store |

A switch compacts the outgoing path before loading the incoming path. This ordering prevents a transient double-full context. A return can promote an archived ancestor back to `preserved`; the reference design uses a bounded ancestor horizon (`h = 3`). Eviction follows a subtree rule so a live child does not lose its provenance chain.

## Boundary decisions

The paper describes four transition types:

- `continue`: remain on the active path.
- `return`: revisit an existing path.
- `dependent branch`: create a child task with dependency on the active path.
- `independent branch`: create a separate task path.

The proposed detection cascade combines lexical heuristics, embedding similarity, and a lightweight classifier. EdgeForge will start with deterministic heuristics and explicit navigation; optional embeddings or classifiers must not become mandatory runtime dependencies.

## Context composition

A CMP request may contain:

```text
compact session map
+ selected ancestor waypoints
+ active waypoint
+ bounded active transcript tail
+ current request
```

The intended property is not merely adding memory to the old context. The harness must remove irrelevant path messages from the outgoing model request while preserving persisted history and valid tool-call/tool-result relationships.

## What EdgeForge has today

EdgeForge v0.2.0 implements the foundation: project-local notes, native OpenCode session resolution, bounded note injection, and a deduplicated compaction marker. It does **not** yet implement the full hierarchical graph, waypoint schema, lifecycle, boundary detector, selective message assembly, or atomic path swap. See the [gap analysis](gap-analysis.md) and [roadmap](../../ROADMAP.md).
