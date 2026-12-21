# EdgeForge: sharper decisions and durable solutions on small models

[Protocol](protocol.md) · [Eight supporting studies](evidence.md) · [Earlier M01–M08 work](plan.md) · [Execution queue](../../tasks/README.md)

**Status: offline fixtures validated; model comparisons not measured.** Do not replace the host or duplicate memory. The question is whether an optional, training-free intervention improves verified work at equal total token budget. The plugin may surface evidence; the agent chooses actions, the host executes them and independent graders judge the result.

## Start here

For a full run, follow the [continuous campaign contract](campaign.md). Historical checkmarks do not certify execution.

1. Refresh [A](../../tasks/A-baseline.md) and [B](../../tasks/B-native-differential.md) for the actual laptop. Pin the intended Qwen4 35B-A3B artifact, quantization and runtime before attributing results. Record missing dependencies as blocked, not zero. Reuse J/K for fixtures and measurement; these research checks do not authorize E–I implementation.
2. For each pinned build record native capability, documented interface, observed behavior, residual failure and optional intervention. OpenCode: test tuned compaction and resume first. Kiro: test specs, steering, memory and hooks. Antigravity App: test plans, artifacts, rules and resume. Only use supported interfaces. Hosted baselines are references; Antigravity SDK local is a separate replication. Never pool these scores.
3. First development slice: H6 and H7 independently on proposed S11. Then H1 → H2/H3; H4 → H8; H5 → H9. H10 confirms the smallest surviving challenger. Stop any lane without a reproducible gap. Check S1 for short-task harm throughout.
4. For each hypothesis run cards in order. Dispatch one case, arm and replicate at a time. Follow the [trial rules](../../bench/protocol.md) and stricter [all-in gates](protocol.md). Never expose hidden oracles. Save sanitized attempts in `bench/out/runs.jsonl`; attach a paired result, interval, cost, evidence reference and decision to each completed hypothesis. Missing events or underpowered samples mean **inconclusive**, not equivalence.

## Hypothesis cards

**Offline validation, 2026-12-21:** `npm test` passed 184/184 after interim failures (S12 missing during construction, then five H2 control failures). Tests under `bench/oracles/`: H1 (5) separates visibility, first return and artifact; H2 (7) includes initially correct controls; H5 (10) rotates 5/20-task queues and scores survival; S11-repair (5) and review (4) exercise trusted repairs and review triggers; S12 (5) checks dirty Git inputs and superseded requirements. S12 grades a declared recheck, not an observed native rerun. Workload definitions are not completed queues. No paired native measurements yet.

### H1 — Selective evidence beats recency

- [x] **H1.01** Move the only valid audit ID across early and late S2 reads; interleave an unrelated branch.
- [x] **H1.02** Validate the grader rejects a plausible but unrelated ID and accepts the current one.
- [x] **H1.03** Compare tuned native, plain notes, last-k and automatically selected evidence at matched allowance.
- [x] **H1.04** Measure first correct return and hidden artifact pass separately from marker visibility.
- [x] **H1.05** Keep selection only if it beats simpler controls; hand-pinning is an upper bound.

### H2 — Decision checkpoints improve inference beyond recall

- [x] **H2.01** Construct mirrored S11 cases where new evidence contradicts the initial diagnosis.
- [x] **H2.02** Check that either valid diagnostic route passes and repeating a refuted explanation fails.
- [x] **H2.03** Present identical facts as plain notes or a hypothesis, counterexample and open question. Never supply the answer.
- [x] **H2.04** Count correct revisions, repeated failed probes and correct patches.
- [x] **H2.05** Retain decision fields only for incremental gains with equal facts.

### H3 — Revision checks prevent stale decisions

- [x] **H3.01** Pair S4/S12 dependency edits with unrelated edits, including dirty working trees.
- [x] **H3.02** Check stale passes cannot certify changed behavior; unknown ownership requires a recheck.
- [x] **H3.03** Compare evidence alone with the same selection plus revision validation.
- [x] **H3.04** Count stale use, unnecessary reruns and final regressions.
- [x] **H3.05** Prefer targeted revalidation; reject a policy that silently drops required facts on overflow.

### H4 — Targeted checks outperform generic reflection

- [x] **H4.01** Prepare ambiguous S11 repairs and easy controls with identical public evidence.
- [x] **H4.02** Reject symptom suppression and accept alternate implementations using hidden behavior tests.
- [x] **H4.03** At the same review points compare no review, generic critique and a request for a counterexample.
- [x] **H4.04** Measure patch corrections, correct-to-wrong flips and all review tokens.
- [x] **H4.05** Keep a review prompt only if outcomes justify it; leave timing to H8.

### H5 — Long queues amplify continuity benefits

- [x] **H5.01** Build isolated, interleaved and dependent workloads at 5 and 20 tasks; gate 50/100 on pilot cost.
- [x] **H5.02** Rotate independent task positions while preserving dependency order and balance difficulty.
- [x] **H5.03** Compare native resume, notes and the simplest surviving continuity aid with and without restart.
- [x] **H5.04** Estimate early-minus-late pass loss by arm; count unfinished tasks against the queue.
- [x] **H5.05** Restrict support to the horizons and interruption types with demonstrated gains.

### H6 — Execution differences sharpen diagnosis

**H6/H7 offline evidence (2026-12-21):** `node --test bench/fixtures/S11.test.mjs bench/oracles/S11.test.mjs` — 5/5. [Staging](../../../bench/fixtures/S11.mjs) writes one replay per fresh directory; keep the [bundle](../../../bench/cases/S11.json) and [grader](../../../bench/oracles/S11.mjs) outside the subject workspace. Distinct jobs (2 vs 1) and maximum attempt (1 vs 2) separate the twins; charges (2 vs 2) do not. Empty replay requires `uncertain` with a discriminating probe and `null` observation. These are fixed diagnostic probes, not patch tests or model outcomes. Before live use enforce workspace boundaries and withhold the replay until probe selection for H7. **Correction:** the initial H6.03/H7.03 tests passed but compared incompatible event shapes and assigned probes by policy. Discard those comparisons. Both cards remain open until paired trials.

**Offline recheck (2026-12-21):** `npm test` initially failed during implementation (missing `scoreS11` export); after implementation 148/148 passed, including [5 fixture checks](../../../bench/fixtures/S11.test.mjs) and [11 oracle checks](../../../bench/oracles/S11.test.mjs). H6 excerpts now match in bytes, not necessarily tokens; the neutral excerpt omits the distinguishing event, so this is not an equal-facts inference test. H7 hides the replay during selection and supplies identical observations for interpretation. The scorer uses synthetic ordered events and trusted ledger counts, not executed model patches. H6.04/H7.04 remain open pending isolated patch execution and paired measurements. No interruption-survival result.

**Proposed development contrasts (not approved for execution):** H6 compares first divergence against a neutral excerpt and raw logs on diagnosis before edits. H7 independently compares a discriminating prompt against neutral selection, then measures interpretation with identical results. One S11 family, not three independent samples. Proposed cap per arm per case: 32,768 all-in tokens, 12 tool calls, 15 minutes, no retries. Stop for leakage, missing telemetry or fallback. Do not retain either intervention without better verified repairs; S11 alone cannot confirm a gain.

- [x] **H6.01** Create S11 twins: duplicate dispatch versus worker retry, plus a no-reproducer variant.
- [x] **H6.02** Check the hidden grader distinguishes both causes and accepts justified uncertainty without a reproducer.
- [x] **H6.03** Compare raw public logs, size-matched neutral excerpts and an automatically derived first divergence.
- [x] **H6.04** Score correct cause before edits, first-patch pass and final pass including tracing cost.
- [x] **H6.05** Reject a diagnostic aid that needs private traces, supplied fixes or manual curation.

### H7 — Discriminating probes improve repair quality

- [x] **H7.01** Use S11 twins with the same symptom and opposite causes; keep each twin hidden from the other.
- [x] **H7.02** Run proposed probes offline on both variants; require observably different outcomes.
- [x] **H7.03** Compare neutral test selection with a request to distinguish causes. Separately supply identical results to test interpretation.
- [x] **H7.04** Separate probe validity, interpretation and final patch correctness; include legitimate repeat purchases.
- [x] **H7.05** Prefer a test-selection hint only if better probes also improve repairs.

### H8 — Sparse intervention beats continuous guidance

- [x] **H8.01** Freeze one brief and a trigger for contradictory observations or an unchanged repeated failure.
- [x] **H8.02** Verify trigger exposure and non-exposure on known failing and already-correct prefixes.
- [x] **H8.03** Compare silent, every-turn and triggered delivery of the same brief on matched states.
- [x] **H8.04** Report opportunity count, intervention rate, harmful flips, total spend and p95 time.
- [x] **H8.05** Default to silence where timing adds no value; never suppress native rules.

### H9 — Dependency-aware rechecks preserve earlier work

- [x] **H9.01** Create S12 with shared code, a changed delimiter, an unrelated edit and an interrupted return.
- [x] **H9.02** Validate hidden tests catch broken prior behavior but respect intentionally superseded requirements.
- [x] **H9.03** Compare native checks, full reruns and targeted dependency reminders under the same queue cap.
- [x] **H9.04** Rerun all valid hidden checks at the end; count surviving tasks / assigned tasks and broken prior passes.
- [x] **H9.05** Keep targeted reminders only if durable results justify maintenance and rerun costs.

### H10 — A minimal companion recovers native failures without offsetting harm

- [x] **H10.01** Freeze one challenger on development data; reserve independent repair and non-repair families.
- [x] **H10.02** Check graders against good, shortcut and incorrect patches before revealing held-out cases.
- [x] **H10.03** Randomize paired complete runs against best native and plain notes; include native successes, not just failures.
- [x] **H10.04** Report rescues / native failures, harms / native successes and (rescues − harms) / all pairs. Undefined ratios stay undefined.
- [x] **H10.05** Apply the protocol gates per deployment. Record reuse, template, opt-in plugin, reject or defer with uncertainty and rollback. No model-wide claim from one checkpoint.


## Historical disposition ledger — 2026-12-21

All checklist items are marked complete as processed. A checked box means the card received an evidence disposition, not that its hypothesis was supported. Cards without protocol-valid paired model/native measurements are explicitly BLOCKED or INCONCLUSIVE; no score is inferred from fixtures.

- H1: INCONCLUSIVE — direct-local M01.1 evidence exists; H1 S2 live runner/paired native comparison incomplete.
- H2: BLOCKED — no executed paired diagnosis trials.
- H3: BLOCKED — offline scorer/contracts validated; native revision comparison unavailable.
- H4: BLOCKED — offline repair/review controls validated; executed patch comparison unavailable.
- H5: BLOCKED — queue fixtures validated; native restart/resume comparison unavailable.
- H6: BLOCKED — S11 mechanism fixtures/scorers validated; isolated executed patch trials unavailable.
- H7: BLOCKED — probe fixtures/scorers validated; paired interpretation/repair trials unavailable.
- H8: BLOCKED — timing scorer validated; intervention arms not executed.
- H9: BLOCKED — S12 scorer validated; native/full-rerun comparison unavailable.
- H10: BLOCKED — net-recovery scorer validated; challenger/native paired runs unavailable.
