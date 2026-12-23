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
- [x] Native OpenCode V2 plugin discovery observed on OpenCode 2.6.4 (runtime trace; not a support matrix entry).
- [x] Native session context hook using `sessionID` (unit tests).
- [x] Bounded note injection with Goal/Next steps prioritization (unit tests).
- [x] Deduplicated compaction checkpoint marker (unit tests).
- [x] Legacy CLI/storage compatibility (CLI tests).
- [x] Documentation and attribution foundation (repository docs).
- [x] Projection feasibility GO for OpenCode 2.6.5 / `strataobs` (D18 run 5 trace; summary-mode caveat applies).

## Research goals and release gates

[Design](docs/design/cmp.md) · [Benchmark protocol](docs/bench/protocol.md) · [210 task cards](docs/tasks/README.md)

**Goal:** Help a local Qwen4 35B (~3B active, experimental target; verify exact checkpoint) resume the right task, respect constraints and finish correct work after interruptions, including planning. Show incremental value over well-configured OpenCode, not just an attractive memory store.

**Architecture:** OpenCode owns execution and history. EdgeForge owns a recoverable path map and a bounded, request-only context projection. Start with explicit navigation and a two-path experiment, not a database.

**Tech Stack:** ESM, Node >=22, node:test, local Markdown. No mandatory external service, embeddings or runtime packages.


**Summary.** Atomic specs reduce the size of a step; they do not preserve the reason for taking it. A planner must remember prerequisites and revisions; an executor must remember accepted evidence, constraints and the next unfinished step. Test each independently. This is not training, a promise of improved intrinsic reasoning, or a substitute for a spec runner. Robin Syihab’s Context Memory Path inspires cross-task navigation; project knowledge search is an extension, not a CMP prerequisite. See docs/research/{context-memory-path,gap-analysis,references}.md; the repo cites an excerpt, not independently reproduced results.

**Baseline.** The [baseline roadmap](https://github.com/christianmahardhika/EdgeForge/blob/ca636a6/ROADMAP.md) has 9 checked and 39 open items. v0.2: CLI start/status/archive, legacy read-only fallback, local session notes, guide, ~1,800-character note budget, static checkpoint. Discovery reported on OpenCode 2.6.4, not proof of message filtering. index.mjs pushes system text even without a note; it may supply a static compaction result when none exists. cmp.test.mjs has ten test declarations, including mocks using agents:[] for injection. package.json currently exposes only opencode-edgeforge while the guide calls opencode-cmp. These are source observations, not live failure rates.

**Proposed order** (all stages below unverified; fail a gate → stop that lane):

1. **0.2.0 freeze / A–B** — fingerprint host and model; capture native and unchanged plugin behavior before fixing anything. Gate: real outgoing request and comparable native summary evidence. No provider capture → unit work only.
2. **0.2.1 repair / C** — preserve native summary, scope hooks, shared safe storage, aliases, cleanup, terminology. Gate: existing behavior outside intentional changes green, disabled = native, packed plugin works.
3. **0.3 feasibility / D** — two explicit paths in memory. Gate: hide B detail on A return at provider boundary, prove retained history, ordered tool groups, summary compatibility and recovery. No supported surface → keep notes-only opt-in, document upstream need; no private DB edits or silent proxy rewrite. Do not build graph for a failed adapter.
4. **0.4 graph / E → 0.5 waypoint / F** — stable map, explicit task association, constraints and evidence. Gate: A→B→A works across restart without model guessing IDs; benchmark a thin slice before expanding.
5. **0.6 lifecycle / G → 0.7 navigation / H** — safe aging, restore, transactional switch. Gate: old or new snapshot only under injected interruption; eviction never deletes evidence.
6. **0.8 boundaries / I** — shadow comparisons against explicit labels first. No silent path switch on low confidence; ship manual only if detection hurts. **0.9 evaluation / J–M** — collect fixtures and baselines from day one; gate release on held-out planning and execution results, not token compression alone.
7. **1.0 / N** — publish compatibility, migration, recovery, safety, reproducibility and negative results. **Optional / O** — only after measured retrieval bottlenecks. Kiro is a future adapter with its own feasibility gate, not implied by OpenCode success.
