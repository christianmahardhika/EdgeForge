# EdgeForge Research-to-Design Protocol

[Hypothesis tasks](hypotheses.md) · [Literature and bibliography](evidence.md) · [Benchmark protocol](../../bench/protocol.md)

**Goal:** Sustain correct decisions and verified coding outcomes across long tasks and task queues at a fixed total token budget, then determine the least machinery required.

**Architecture:** Compare native behavior and ordinary notes before introducing a companion. The host owns planning UI, tools, permissions, session history and compaction. EdgeForge may serve a bounded, revision-checked working brief, not a replacement agent.

**Tech Stack:** Existing Node 22 ESM benchmarks, hidden graders, Git worktrees and Markdown. No new service required.

---

## Research checkpoint — 2026-12-21

Decision overlay for the [existing execution queue](../../tasks/README.md), not a second implementation backlog. Reference `research/context-retention-m01` at `968d3d1480ab5cb009c3955c5ba515fbd68c2ea0`. Retain `docs/bench/protocol.md` unless an amendment below is frozen before holdout. No new live results.

- `docs/research/context-retention/results.md`: M01.1 raw 4/4, projection + masking 2/4, adding goal 2/4, adding evidence 4/4. Goal + evidence + next action used 36.1% fewer total tokens than raw at 4/4. Four related synthetic cases, assisted extraction, not autonomous SWE. Start with evidence alone; no demonstrated need for every field.
- `docs/research/context-retention/series/README.md`: M02 revision plus dependency filtering kept complete evidence in 144/144 orders with zero stale exposure. Perfect metadata, two toy sets, not independent tasks. Three required facts overrun two slots. M02–M08 offline findings do not establish model behavior.
- Local preflight here: no OpenCode on PATH, empty Ollama list. Exact laptop checkpoint, quantization, tokenizer and tool support unverified. Do not substitute a hosted run. Windows tokenizer path failure previously observed; re-establish baseline before repairs.

## What would count as sustained reasoning?

Distinguish recall (can the agent recover a fact?), inference (can it use the same facts to choose a discriminating check and revise a wrong diagnosis?), and endurance (does this remain true late in a queue without breaking earlier work?). Measure observable decisions, tests and patches, not private reasoning traces or output length. A better result only on missing-fact tasks is a continuity benefit, not improved inference.

### 01 — Establish the ceiling and failure mode

Read `bench/manifest.json`, `bench/run.mjs`, `bench/observe.mjs`, `bench/score.mjs` and the S1–S10 cases/oracles. Run `node docs/research/context-retention/verify.mjs` and the repository baseline suite before changes. Freeze the served checkpoint digest, template, tokenizer, reasoning settings, hardware, context, output reserve, host build, tools and execution limits. Verify real tool calls and usage accounting. Stop on fallback or missing required telemetry.

Compare a short clean task, its interrupted version, and an assisted version with only the necessary current facts restored, never the solution. If even the clean or assisted version fails, first investigate reasoning, task ambiguity or tool reliability. If only the interrupted version fails, prioritize continuity. Reuse S1 short, S2 switch, S3 dependency, S4 revision and S5 compaction as development controls.

### 02 — Prove the integration before building storage (requires 01)

OpenCode local first. Compare observer off/on; verify the actual outgoing request and persisted history independently after A → unrelated B → A, restart and confirmed compaction. Require ordered tool pairs, current request exactly once, no extra history mutations, no cross-session markers or permission changes. Check automatic compaction on/off × projection on/off where supported. Stop an unsafe mode; fall back to explicit read-only notes. No raw prompts or secrets in telemetry.

Kiro IDE/CLI and Antigravity App: audit native specs, rules, memory, artifacts and recovery per build; test a missing capability only. Treat hosted catalogs separately. Antigravity SDK is a distinct optional local replication with its own lightweight baseline, not App support. No adapter if the native feature suffices. No pooling by price, parameter count or product name.

### 03 — Isolate causal mechanisms (requires 02)

Use the existing N stock, T tuned native, P agent-maintained Markdown, R repaired notes and E selective protocol arms. L frozen legacy only if safe. Pick strongest native H on development data. Compare against P/R, not just H. Keep task decomposition identical; separately test native with the same microsteps. M01.1 evidence label E is not the protocol E arm.

| Hypothesis | Matched test | Decision if unsupported |
|---|---|---|
| H1: Current evidence beats recency | Same context allowance; recent tail vs active evidence. Vary early/late placement and noise. Score first valid return and final artifact. | Keep native tail or notes. |
| H2: Structured reasoning aids help beyond recall | Give both arms identical facts and budget. Compare plain facts vs a compact record of hypothesis, contrary observation and unresolved check. No supplied diagnosis or next answer. | Do not ship reasoning scaffolding. |
| H3: Revision checks prevent bad decisions | Evidence only vs evidence plus validation; change dependency, dirty file, requirement or unrelated file. Count stale use and unnecessary reruns. | Drop broad invalidation; report unknown dependencies. |
| H4: Selective verification beats blanket reflection | Same total cap. Compare native, always-review and review only after contradictory evidence, a failed check or a changed dependency. Charge every extra call. | Retain native verification; no extra LLM calls by default. |
| H5: Benefits survive long queues | Counterbalance task order; compare isolated tasks, a dependent chain and independent interleaved tasks. Rerun earlier hidden tests at the end. | Restrict to proven interruption mode or stop. |

Compare runtime selection with model selection over the same candidate records and token allowance only after H1. Both must derive ownership from available events; manually selected evidence is an upper bound. Test missing metadata, conflict and overflow. Stage retrieval or flag insufficient budget; never silently cut a required constraint.

H6–H10 extend these tests to diagnosis, probe selection, intervention timing, regression survival and net recovery. Use the [task index](hypotheses.md) for ordering and individual decision rules.

### 04 — Add independent challenges (requires 03 protocol, before trial scoring)

Proposed future fixtures and hidden grader sources, staged outside the agent workspace at runtime:

- `bench/cases/S11.json` → `bench/oracles/S11.mjs`: two plausible causes of a duplicate payment after a retry. A later observation rules out the initial explanation. Vary the true cause across matched variants. Accept any valid discriminating test or equivalent justified fix. Hidden tests cover retried requests and independent legitimate transactions. Reject disabling retries or deduplicating unrelated orders. Score both variants, not a memorized patch.
- `bench/cases/S12.json` → `bench/oracles/S12.mjs`: interleave export, UI and parser work. Restart, revise delimiter, edit a shared dependency without committing and leave one old passing result. Check latest behavior, earlier invariants and absence of unrelated edits. Include unchanged-dependency twin to detect needless reruns.

Validate each grader against known good, plausible wrong and shortcut patches before trials. Keep unseen repositories and task families for confirmation. Balance difficulty across early/late positions; rotate independent chunks, preserve prerequisites. Report final surviving tasks / assigned tasks, whole-chain pass, late-minus-early pass and completed-then-broken count. Unattempted tasks count against throughput. Compare matched early vs late placements; do not infer drift from increasing task difficulty.

### 05 — Budget and inference (requires 04)

Run the existing six-run S2/S7 smoke only after integration gates. Estimate time, tokens and RAM; obtain budget approval before the existing 180-run pilot or any new contrasts. Screen H1–H10 sequentially on development cases; do not multiply every arm by every scenario. Freeze one challenger, compute cap, hypothesis family, effect margins, sample size and graders before holdout. Randomize paired arm order, isolate workspaces and caches, use identical scripted interruptions. Size with pilot discordance; underpowered results remain exploratory.

- Planning and execution stay separate. Planning: dependency order, feasibility, acceptance and rollback, no edits. Execution: hidden tests AND permitted diff AND all hard constraints. Apply `docs/bench/protocol.md` adjudication and failure handling.
- Primary comparison at equal total token cap: verified success rate. Also report surviving tasks per fixed queue budget. Total tokens per success = all input + output across all attempts, retries, note upkeep, compactions, reviews and failures divided by verified successes. Count cached and reasoning tokens once; missing usage is unknown. Zero successes gives undefined cost, not savings. Report input, output, cache, p50/p95 time and human corrections separately.
- Cluster by independent task or queue, not turn or seed. Use protocol 10,000 paired bootstrap resamples and 97.5% intervals for the two primary tracks. Mechanism diagnostics exploratory unless separately powered. Replicate on a second model before a small-model generalization claim.

### 06 — Select the design (requires 05 held-out evidence)

Protocol gates: no observed integrity failures, no increased constraint violation rate, short-task loss ≤2 percentage points, p95 time ratio ≤1.20. Proposed stricter token amendment: keep the existing input criterion and also test all-in spend so savings cannot shift into generation.

- **Quality:** ≥10 percentage points pass lift vs H, interval lower bound above zero, at equal cap and no increase in observed total tokens per success. Claim improved reasoning support only if the equal-facts challenge also confirms it. Otherwise name the narrower recovery benefit.
- **Efficiency only:** pass difference lower bound ≥−2 points, ≥20% lower input and total tokens per success, both cost ratio upper bounds below 1. Do not claim better reasoning.
- **Simplify:** if simple notes deliver the same benefit within preregistered margins, ship the template, not a controller. If native is equivalent per protocol, ship nothing for that host. If uncertain, do not promote. If integrity fails, disable the affected mode and preserve native state.
- **Conditional minimum:** host-owned spec and history → public event or explicit checkpoint → Markdown references to active constraints, evidence source and revision, unresolved check → bounded on-demand brief. Include decision rationale or review trigger only if its ablation justifies it. Changed inputs mark evidence unverified, not automatically false. Missing permissions or conflicting facts require recheck. Disabling the companion leaves the native session usable. No mandatory graph, vector search, daemon, router or extra model call.

Next deliverable: per-host decision record with paired outcomes, uncertainty, cost, unsupported modes and rejected components. No production changes or full architecture commitment before these gates.
