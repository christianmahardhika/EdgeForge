# EdgeForge H1–H10 — continuous execution handoff

Read as the local research lead. Scope: `research/context-retention-m01`, reviewed at `690c348`. Recheck newer changes before applying. Work on isolated research files only. No production edits, automatic push, provider substitution or unapproved spend. The goal is verified task quality on a fixed small model, not green checkboxes. Use `docs/research/context-retention/{protocol,hypotheses,evidence}.md` and `docs/bench/protocol.md` for the individual contrasts and gates.

## 0. Resolve permissions once before launch

Read [the task cards](hypotheses.md), [protocol](protocol.md) and [evidence review](evidence.md). Existing checks and dispositions are historical, not a completion ledger.

**First local engineering task:** implement and test `bench/run-campaign.mjs` and its drivers offline. This document specifies the interface, not a working live runner. Do not request a live launch until the runner exists. Test interruption/resume, duplicate rejection, missing cells, negative grades, invalid evidence, budget exhaustion and refusal of changed manifests using synthetic data. Run `npm test` and inspect the diff before requesting approval.

**Launch contract:** the lead submits one reviewed suite to the owner. Confirm a local backend with no forwarding, explicit native freeze sign-off, isolated sandbox, model and runtime identity, reviewed runner and grader hashes, exact case/arm/replicate matrix and hard spend/time limits. Bind these to an immutable manifest digest. Record approval outside the evaluated workspace. The tester accepts `RUN CAMPAIGN` only after this review, using the exact permission-gated command `node bench/run-campaign.mjs` without arguments. The driver must verify the approved digest and code before execution, refuse drift and redirects, enforce cumulative caps across resumes, and reject arbitrary commands or endpoints. Keep approval and grader data outside model inputs. No automatic retries, fallback, or broader permissions. A changed suite needs new approval. M011 remains a separate single-probe path.

## 1. Continuous loop

- Refresh the remote revision and inspect local changes without overwriting them. Treat historical [x] as processed only. Build a separate execution matrix for every H card and planned cell. Preserve previous attempts, including invalid responses. Do not count a fixture, a transport smoke, a direct API call or an approval as a completed native trial.
- Freeze the manifest and graders before confirmation. Estimate pilot cost from smoke first; use a preapproved ceiling for tokens, elapsed time, attempts and local resources. Require explicit approval for a larger budget. Never silently reduce sample size. Split development from unseen confirmation; do not tune on holdout.
- Loop: select the next ready cell → run → independently grade → append sanitized evidence → atomically checkpoint → immediately select the next cell. No routine questions or end-of-turn handoffs between cards. Use a deterministic local queue driver if agent turn limits would otherwise interrupt the run. On restart reconcile run IDs and pending cells; do not rerun completed cells. Give the model one task, not this backlog or the grader.
- If a prerequisite fails, fix permitted research infrastructure with a failing test first; preserve old records and version changed contracts. Require explicit new authorization for infrastructure retries. Never retry a wrong answer until it passes. Quarantine blocked lanes and drain independent work. Pause affected activity on unsafe execution, leakage, changed model or exhausted budget. If nothing is runnable, return INCOMPLETE with one consolidated blocker list and resume cursor, never DONE.

## 2. Repair the measurement path before spending inference tokens

1. Run `npm test` and `node docs/research/context-retention/verify.mjs`. Record actual baseline and tokenizer availability. Pin served model, digest provenance, template, quantization, reasoning mode, sampler, context and host. Verify real native tool round-trip, outgoing prompt and intact history. Keep raw prompts and private reasoning out of stored evidence.
2. H6 `bench/run-h6-local.mjs`: `trace.slice(0,1)` produces identical events for a and b. Replace it with an observable difference derived from both events, not the answer. Blind arm and variant labels. Compare raw, size-matched neutral excerpt and divergence; include c for uncertainty. Test that swapping labels cannot change the grade. Grade parsed diagnosis independently of HTTP success, then execute the repair in isolation.
3. H7 `bench/adapters/qwen-local.mjs`: arm currently does not change the prompt, and `gradeProbe(input.probe)` scores a caller default, not the choice. Supply the public symptom and probe definitions. Require a model-selected probe, compute the observation from the fixture outside the model, then request the diagnosis. Never accept a self-reported observation as evidence. Test that charges cannot discriminate the twins, jobs or attempts can, and a bad model choice fails even with a good caller default. Run interpretation with matched observations separately. Grade the final patch using trusted execution.
4. Validate errors and sanitization: malformed JSON, missing fields, truncated response, model mismatch, missing usage, timeout and cancellation. Preserve run ID, request digest, finish reason, schema validity and stage reached. Invalid output fails end-to-end; unobserved later stages are null, not evidence of incorrect reasoning. Keep the historical 512-token failures separate.
5. On development fixtures only, compare caps 512 → 1024 → 2048 → 4096 as authorized. Change one factor at a time; test thinking settings and schema decoding only if supported. Record prefill/decode timing if measurable. Freeze the cheapest reliable configuration for both arms. If none works, do not promote the lane.

## 3. Execution order and evidence required

Run each contrast against the best tuned native baseline and ordinary agent-maintained notes where applicable. Run direct diagnostics separately. Use identical workspace starts, budgets and user cues, randomized paired order and independent hidden grading. Implement missing live drivers under `bench/` before claiming coverage. A scorer alone is not a driver.

- H6 — S11 a/b/c: compare diagnostic representations; report cause accuracy, abstention, first patch and final hidden repair outcomes.
- H7 — S11 twins: neutral vs distinguish-causes prompt; report selected probe validity, interpretation and executed repair separately.
- H1 — S2 early/late evidence and interrupted return: compare recency and autonomous selection. Measure visibility, first correct return and final artifact. Hand-pinned evidence is only an upper bound.
- H2 — identical visible facts, plain vs structured decision record. Measure correction of a contradicted diagnosis, repeated bad probes and patch quality.
- H3 — S4/S12 relevant vs unrelated edits including dirty files. Compare selection with/without revision checks; tally stale reliance, needless reruns and regressions.
- H4 — identical review opportunities: no review, generic review, targeted counterexample. Count rescues, harmful flips and all review spend.
- H8 — freeze one brief; compare silent, every-turn and triggered delivery. Verify actual trigger exposure, cost and p95 latency.
- H5 — isolated vs interleaved and dependent queues, uninterrupted vs real restart/compaction. Counterbalance difficulty; measure late quality loss and unfinished work. Start 5/20; 50/100 only under the approved protocol. Unrun required horizons stay pending.
- H9 — S12 native, full rerun and targeted rechecks. Independently rerun all still-valid prior requirements at the end; report surviving tasks / assigned tasks and broken prior passes.
- H10 — freeze one minimal challenger before unseen repair and non-repair families. Run paired full native and notes controls including previously successful paths. Report rescues/native failures, harms/native successes and net lift/all pairs. Zero denominator means undefined. No eligible challenger means H10 is blocked, not a win.

## 4. Completion contract

Create a durable local evidence directory outside the evaluated workspace. Maintain the frozen manifest, append-only attempts, independent grader results, per-H summaries and a resumable progress ledger. Never commit secrets, raw model content or hidden tests into an evaluated workspace. Publish only sanitized summaries with reproducible commands, exact revisions and evidence hashes.

For each planned cell reconcile `(suite version, deployment, H, case, arm, replicate)` against measured records. Detect duplicates, absent pairs, unmatched budgets, missing grader results and invalid telemetry. Count every failed attempt in spend. For each H report scheduled/executed/valid pairs, exclusions, outcomes, uncertainty, total tokens per verified success, p95 time, limitations and design decision. Use task-cluster intervals and the protocol gates, not a pooled score. Keep planned and executed counts separate.

DONE only when all H1–H10 required trials and independent grades are accounted for, no unresolved blockers or missing evidence remain, the report recomputes from the ledger, and final tests and integrity checks are documented. A negative result is complete. A fully executed but statistically inconclusive study may be complete with a DEFER verdict; missing trials cannot. Never mark an unsupported hypothesis proven. Summarize once, with the evidence paths, remaining uncertainty and per-host reuse/template/plugin/reject/defer decision.
