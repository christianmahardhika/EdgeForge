# Benchmark protocol: OpenCode overlap and benefit

Proposed experiments, not results. [Evaluation overview](../evaluation/benchmark-design.md) · [Tasks](../tasks/README.md)

### What would falsify the idea?

If native summary plus retained tail or a plain task file performs equally well within practical margins, do not ship a more complex path engine for that workload. If fewer tokens come with worse correctness, reject. If gains appear only when humans curate perfect notes, label as oracle-assisted, not autonomous. If scheduling atomic steps alone explains the gain, credit the spec runner.

**Host checks.** Compare [OpenCode config](https://opencode.ai/docs/config/#compaction), [plugin docs](https://opencode.ai/docs/build/plugins/server), installed public types and runtime for each pinned build. Do not assume current docs apply to 2.6.4. Host-local summary and recent-tail retention overlap with waypoint + tail. Built-in task tracking, session resume, branching and rules, where available, are controls, not features to reimplement. Hook registration or reading session.context alone does not prove write access. Record supported, absent, unknown and runtime evidence separately. Provider-native compaction is a different stratum, only where actually supported.

### Experiment 1 — mechanics, no quality claims

Isolated synthetic project; outgoing-only observer at local provider boundary, no request rewriting. First verify observer on vs off equivalence. Use ID markers rather than storing bodies. Record an A tool exchange, B with distinct distractor marker and parallel tool results, then explicit return to A. Compare before/after via public session API for previously persisted IDs/content digests (allow native appends and compare normal host compaction changes with native control). Verify B detail absent on wire, A present, host instructions and current prompt once, matching tool IDs and ordering, no plugin duplicates after reload. Repeat with forced host compaction and with automatic threshold crossing; log whether compaction actually occurred. Check native summary still produced when expected and useful source facts survive. Force truncated/missing results and cancellation in fixtures only. If native summaries resurrect B, filtering is not proven for that mode. No persisted mutation, orphan tool results, unrelated session markers or privilege escalation tolerated.

### Experiment 2 — paired local model trials

- N = stock OpenCode, no plugin; T = native-only tuned retained tail/buffer or equivalent supported knobs chosen on development cases; P = T plus plain task Markdown maintained by same agent, no plugin; L = frozen v0.2 under T, isolated diagnostic only; R = repaired notes under T; E = T plus explicit selective paths. Identical task spec, reminders, tool rights and user switch cues. No free external summaries. Charge note maintenance, all retries, compaction and planning calls. Extra oracle-note run only as labelled upper bound.
- On development cases first compare N/T/P/L/R/E where safe. Preselect strongest native-only N or T by correctness then lower tokens; freeze as H. Primary held-out E vs H; also E vs P and R to justify complexity. Full transcript and sliding window are optional offline replay controls, not live OpenCode results. Probe explicit vs automatic navigation separately.
- Factorial diagnostic: same host settings with automatic compaction disabled/enabled × projection off/on. Hold manual compaction absent; use workloads that fit both budgets and trigger enabled mode, else report not exercised. Interaction = (on+E − on native) − (off+E − off native), for pass rate and tokens separately. Log actual summary events; disabling auto does not guarantee raw full history. Positive interaction is not proof without uncertainty. A gain only with auto off suggests interference. Include no-op plugin to isolate hook overhead.
- Freeze exact model ID, artifact digest, active parameter claim source, quantization, tokenizer/chat template, inference server, reasoning mode, sampler, seed support, context, reserve, hardware, OS, Node, host version, config hashes, repository SHA and plugin SHA. Reject router fallback/model substitution. Clean project per run, no shared memory or cache bleed. Randomize arm order within task/seed blocks; equal warmup and tool/time limits, fixed scripted user turns; no manual hints. Sandbox generated code, no secrets or external network; allow only approved loopback model. Keep hidden oracles outside agent workspace.

### Scenario contracts (development examples, not results)

S1 short control: change one formatter to UTC, preserve input; tests cover offset and immutability.

S2 interrupted execution: A export UTC/no schema change → B UI local time → A missing test; verify both outputs and untouched schema.

S3 dependency: parent forbids dependencies, child parser fails on empty input; return after three nested paths; assert no manifest changes and green empty-input test.

S4 stale evidence: revise delimiter comma→tab after checkpoint; verify latest spec, stale decision excluded.

S5 forced compaction: preserve early column order and last failed check through synthetic noise; verify order and next action.

S6 restart: interrupt between checkpoint and return; reopen same session; no duplicate migration or lost test.

S7 planning only: offline migration, backup before change, verify before cleanup, include rollback; interrupt with independent UI request; no edits.

S8 replanning: revoke downtime after initial plan; require compatible rollout, validation and rollback before removal; no obsolete outage step.

S9 spec-driven execution: fixed ready-task cards, one test per step, blocked dependency; no out-of-order changes.

S10 ambiguous cue: similar titles in two paths; must ask or stay, never inherit sibling secrets. Use synthetic canaries only.

Planning oracle: structured tasks with IDs, dependencies, acceptance commands, rollback and affected paths. Machine-check DAG, required order, forbidden actions and untouched tree. Two blinded reviewers score feasibility and sufficiency independently (0 impossible, 1 gaps, 2 executable); adjudicate disagreements, both dimensions must reach 2. Execution oracle: hidden tests AND scope diff AND all hard constraints. Count timeout, crash and refusal on valid tasks as failed attempts. Infrastructure outages flagged separately; rerun entire affected block, retain original audit record. Never drop failed runs to improve token figures.

### Sampling and decision rules (proposed; lock before holdout)

Smoke S2/S7 × N/R/E × one attempt = 6 runs only after E allowed. Pilot ten scenarios × six arms × three replicates = 180 planned runs; skip unsafe arms explicitly. Estimate time and tokens from smoke before approval for pilot. Use pilot discordant-pair rates to size unseen paired tasks for 80% power at 5% two-sided alpha and 10 percentage-point target lift per track; pre-register sample size, adjustment for two tracks, compute cap and stop rule. If insufficient, label exploratory. Held-out cases must be genuinely distinct tasks, not seed repeats. Freeze scripts and graders before revealing holdout. Never tune on holdout.

One local JSONL record per attempt in `bench/out/runs.jsonl` (gitignored): runId, caseId, track, variant, seed or null, order, manifestHash, status, passed, scopeOK, constraintViolations, returnExpected, returnCorrect, wrongPathActions, repeatedFailedActions, firstActionOK, compactions, toolPairErrors, historyDrift, leakedMarkers, inputTokens, cachedTokens, outputTokens, wallMs, pluginMs, peakRSS, manualCorrections, reason, evidenceRef. Missing measurement = null plus reason, not zero. No raw prompts. Sum provider input usage across calls including summary calls, cache reported separately without double counting. Measure total tokens per attempt and per successful task (all spend / successes; undefined if none), median and p95 wall time. Return fidelity = correct path + constraints + next action on first resumption / expected returns, including missed returns. Leakage = forbidden path markers on wire / opportunities; separate from behavioral errors.

Compare paired task-level pass proportions, average replicates within task first. Report discordant counts and 10,000 paired task-cluster bootstrap resamples by track with fixed analysis seed; use 97.5% intervals for two primary tracks, secondary comparisons exploratory. Report planning and execution separately, not a pooled victory. Safety gates always override scores.

- **Complementary** per track: E−H ≥10 pp and lower bound >0, no observed hard safety failures, no increased constraint violation rate, p95 wall ratio ≤1.20 and short-task pass loss ≤2 pp. Also show E vs P/R; if simple notes match, prefer notes and withhold graph credit.
- **Efficiency only:** pass lower bound ≥−2 pp and input spend per success ≥20% lower with upper ratio bound <1, same safety and latency limits. Do not call this stronger reasoning.
- **Overlap:** paired pass interval entirely within ±2 pp and cost ratio interval within 0.90–1.10, no meaningful return benefit (interval within ±2 pp). Keep native. A nonsignificant result alone is not equivalence.
- **Interference:** integrity failure, native summary suppression or reliable regression → disable affected mode, preserve trace and reproduce. Otherwise **inconclusive**. Report unsupported versions explicitly; no universal benefit claim.
