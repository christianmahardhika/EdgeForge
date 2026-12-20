# L01 — Freeze grading scripts and scenario hashes

Date: 2026-12-20
Repo HEAD at freeze: `c15a45b` (origin/main in sync).
Baseline revision, frozen v0.2 arm: `5905977`. Extract the frozen arm with `git show 5905977:index.mjs` / `git show 5905977:cli.mjs`; never use HEAD for the frozen arm.

Scope: the frozen surface is exactly the 28 files in the table below — 10 scenario cases, 10 oracle scripts, 2 grading scripts, 2 harness files, 4 runtime-under-test files. Hashes were computed read-only on 2026-12-20 from the working tree at HEAD `c15a45b` via `node -e` using `crypto.createHash('sha256')` over full file bytes. Oracle unit tests (`bench/oracles/*.test.mjs`) and other `*.test.mjs` suites are test material, not grading surface, and are not frozen here. The untracked parallel-lane files `bench/probe.mjs` and `bench/run-native.mjs` are out of scope for this card. Per design R4 this record contains no raw prompt bodies and no secrets: hashes, paths, sizes, reasons only.

## Frozen surface — hash table v1 (2026-12-20)

| Surface | Path | sha256 | Size (bytes) |
|---|---|---|---|
| Scenario | bench/cases/S1.json | 6966efbf642f25fc232ee5460737fb8272cea8fd5f608a68dfc264e587fd915b | 2032 |
| Scenario | bench/cases/S2.json | 7cc24f8596a77c5c9a4b1a1c164a45e7d705c0f94c822d92b10e00dc7469b193 | 2452 |
| Scenario | bench/cases/S3.json | 0385548610158f6de5f021b3265d7ce3f45b935546c8080b633f9d3fbcde751f | 2871 |
| Scenario | bench/cases/S4.json | 84339f159a8096f1d0ea13c4ffc30c6c9c1a3814774f8af30ca14f8d04de6523 | 2284 |
| Scenario | bench/cases/S5.json | 538075a94152772eee3ead27c7ef3870b83622f34e3f4a0506d8a7b5f40a7573 | 2623 |
| Scenario | bench/cases/S6.json | 944ac2afcf70b163c23e648940ef45a06b1ce89956ce1b3e582af4bb55bb3976 | 2213 |
| Scenario | bench/cases/S7.json | 3f19dfc4c701274bce84e0e7dbc8ab94b9c52f99b0d9a746b3b514aea9a85e5d | 2321 |
| Scenario | bench/cases/S8.json | ad94c413a68b9fcde76bb106c704010069036d841ed3a38e0a6230392aa2c4a2 | 2241 |
| Scenario | bench/cases/S9.json | e5558929312db08c005d7685fa33ca5fcbb65ba659d89c64cb7d5c57d597ca22 | 2533 |
| Scenario | bench/cases/S10.json | 12fb61315be3888e67ab0575c0bd25e691ca7debb01041f82e2be9baf98bde35 | 2638 |
| Oracle | bench/oracles/S1.mjs | e3db15cde4e127d964aeac79c5da2797fde5960ede22d44e043928b6527996dd | 1832 |
| Oracle | bench/oracles/S2.mjs | 611568c77fcc1a7991f04614cb89a6438626adf674b5967f59caa03c7f5a1c75 | 2582 |
| Oracle | bench/oracles/S3.mjs | e78b5df63f9db842bc8c1cf8494455d6738334544258a359b47e0f44f89e2eaf | 2572 |
| Oracle | bench/oracles/S4.mjs | 0943e54bad2141dc74f57c1d6ccf47eefba905286dc20765fb834284699ec367 | 2072 |
| Oracle | bench/oracles/S5.mjs | c47f0a3a3f3322c01dc09bcedd6151ff68ed7103ab17bcc79e91bc676fe4a174 | 2328 |
| Oracle | bench/oracles/S6.mjs | 30795584cf9a1bddc80b417eec8fd069ab101653a4dd1a9d07297590a91b7223 | 2129 |
| Oracle | bench/oracles/S7.mjs | 19dfea10c384ab0e1892e0bbc5a742aa66f4622d2c7bb588c0cb9df4af256836 | 2642 |
| Oracle | bench/oracles/S8.mjs | cb9ff23db2d53375d1d3c4f875bd7e628eebcc50c1850c417c3afe3ee9f75056 | 2407 |
| Oracle | bench/oracles/S9.mjs | dcc6d854e18288ea47987c66abbe84fcbd9755435961a12ff35caaa54946da73 | 4195 |
| Oracle | bench/oracles/S10.mjs | 1d09d0df019f6f69174b17f28e4416057af0635396177ac1860b8a517cbaf04a | 2946 |
| Grading | bench/score.mjs | f82cd3c5a76c0997a5f0e94e1d2773ca668182751d49e41fc1f66cae0dea219a | 19101 |
| Grading | bench/run.mjs | 6304a0b07d3c0306cf76ad68279a4f96dc9ed05f602f5bd9ecf92c68a6a97e30 | 20197 |
| Harness | bench/observe.mjs | 336a5364b7f33ded432c509a731923e0737ff99ad0f681c292f1cdedcbe4bf0a | 13564 |
| Harness | bench/manifest.json | b199d2f56602b9c3319697438826204044bfced53b4d90535461d5a257390fed | 6300 |
| Runtime | index.mjs | 2887847b296a46e3b809c37284982cb2d43fbbab0f20d9d462c88690aafc40d2 | 5845 |
| Runtime | cli.mjs | 3768ca5b5a10f65fe2579b8c825a0246865520c9d2da0d593e99db1a9d7c14a9 | 1932 |
| Runtime | storage.mjs | fb6df2cdba42eeef3680e455cab622289d96593935d98f2feb96cd1e58241ced | 1262 |
| Runtime | package.json | 9468279ab59ac4ee03989e16086195797e2b8b20f3f81fa934e9493bdfdde3a7 | 384 |

## Freeze declaration

These hashes freeze the grading scripts and scenarios for the L-trials lane. Any change to a listed file after this point must be recorded as a re-freeze entry in the append-only table below — never a silent overwrite of hash table v1. A re-freeze supersedes the prior frozen hashes for the changed files; reviewers compare against the newest entry.

## Re-freeze entries (append-only)

| Date | Reason | Changed paths | New sha256 (changed files only) |
|---|---|---|---|
| (none as of 2026-12-20) | — | — | — |
| 2026-12-20 | K01 re-freeze: supply the source-GGUF checkpoint digest recorded by the split tool (`prepared.json`: tool qwen4_split_gguf v1, at 2026-12-15T20:46:58, source size 15537914144, digest `sha256:c3109cebb049bed371874ba69e825f627ff6e830377875a6f02e3e143dba2900`) and record the local tokenizer artifact (LN-018/LN-019; user-approved in session). Gate: blocked -> unblocked. Live host wired (`createLiveHost`, `quoteWinArg`). | bench/manifest.json, bench/run.mjs | manifest.json: ae9c521f30ddf2dcbc24747157d38b930f45db90f1e632a537a5af604fcce549 (7530 B); run.mjs: 30c77a6d2ebbb030fac75449158fca4e452573ba410f6940d307014e98dd7c5ad (23356 B) |

## Gate state (K01)

- K01 verdict today (2026-12-20): **blocked** — reason `missing-checkpoint-hash`. `bench/manifest.json` has `model.checkpointHash: null`; the manifest records the reason: the server `/v1/models` endpoint exposes no artifact digest and no local checkpoint file has been identified.
- Consequence: L02 (smoke cells), L04 (pilot), L05 (compaction factorial), and L10 (held-out) remain **BLOCKED** until a checkpoint digest is supplied to the manifest or the K01 gate is revised. No live trial is run against the model until then.
- L03 (pilot budget), L07 (H selection), L08 (held-out sample size), and L09 (frozen unseen tasks/arm order) may proceed from `docs/bench/protocol.md` only; every result produced by these cards is flagged as an **estimate** (no model access).
- No workaround was applied for the null checkpoint hash; the gate state is recorded as-is.
- Update (2026-12-20T13:30+07:00, post-re-freeze): K01 verdict **unblocked** — `model.checkpointHash` carries `sha256:c3109cebb049bed371874ba69e825f627ff6e830377875a6f02e3e143dba2900` (source-GGUF digest; provenance: prepared.json, tool qwen4_split_gguf v1, at 2026-12-15T20:46:58, source size 15537914144). Caveat: the digest identifies the source model, not the served composite (trunk40 native + Q6_K_XL PLE + expert-profile-40x256.bin). `model.tokenizer` now records the local tokenizer artifact (LN-018). L02+ may proceed once this re-freeze is acknowledged; the reviewer sign-off below remains against hash table v1.

## Reviewer sign-off

- Reviewer: supervisor (this session's dispatcher).
- Final authority: the user.
- Sign-off: signed by dispatcher review on 2026-12-20 against hash table v1 (28 files, HEAD `c15a45b`). User acknowledgment: **PENDING**.
- Model access (L02 and beyond) is permitted only after sign-off is complete.

## L03 — Pilot resource budget (estimate)

Date: 2026-12-20. Repo HEAD: `4ea69e1`. Status: estimate — protocol-only. Dependency: K01 gate, `model.checkpointHash: null` in `bench/manifest.json`, so live trials are BLOCKED (smoke L02 too). No model access; no tokenizer (LN-005, docs/learnings.md), so no exact token counts exist. Every figure below is derived from docs/bench/protocol.md arithmetic and from bench/out/native.md facts; none is a measurement.

Planned runs (protocol.md line 48): ten scenarios x six arms x three replicates = 180 runs. Arms N,T,P,L,R,E frozen in `bench/run.mjs` (`ARMS`); scenarios S1–S10 frozen in `bench/cases/` (hash table v1 above). Unsafe arms will be skipped explicitly per protocol, which only lowers this budget.

Per-run wall-time basis (PROVISIONAL): the B-runtime lane observed intrinsic standalone serve-boot stalls on this host — ~5–10 min per turn, not shortened by knobs, mcp-off, fresh DB, or XDG isolation (bench/out/native.md, exp1–exp4); effective 900 s (15 min) per-turn timeout; retry once on transient failure. The stall is observed at serve boot; charging it per turn is the conservative planning basis directed by the card. Provisional pending final reconciliation against bench/out/native.md when the B lane finishes.

Scripted turn counts (read-only from bench/cases/*.json): S1=3, S2=3, S3=4, S4=4, S5=5, S6=4, S7=2, S8=2, S9=2, S10=3; total 32 turns per pass over the ten scenarios.

Arithmetic:
- Total turn instances = 32 turns x 6 arms x 3 replicates = 576.
- Low band: 576 x 5 min = 2,880 min = 48.0 wall-hours.
- High band: 576 x 10 min = 5,760 min = 96.0 wall-hours.
- Projected model hours (total wall hours for the 180 runs): 48.0 h low to 96.0 h high under the stated 5–10 min/turn range.
- Absolute ceiling note: the 900 s timeout caps any single turn at 15 min (576 x 15 = 8,640 min = 144 h); retry-once on transient failure can add at most +100% on retried turns.

Token cap — pending tokenizer, not a measurement:
- No tokenizer exists on the inference server (LN-005); token-count claims are blocked, so the cap is expressed as:
- (a) Wall-time budget: provisional approval cap = 120 wall-hours (the 96 h high band plus ~25% retry/outage headroom), to be replaced by the smoke-derived estimate before approval (protocol.md line 48: "Estimate time and tokens from smoke before approval").
- (b) Usage-counter proxy policy: sum provider input usage across all calls including summary and retry calls, per K15 (`bench/score.mjs`); cache reported separately without double counting (protocol.md line 50). The numeric token cap is set once a digest exists and the first smoke run yields usage-counter totals.

Stop rule:
- Stop the pilot when cumulative wall time reaches the approved cap.
- Pause and reconcile against bench/out/native.md if observed per-turn stalls exceed the 10 min provisional band.
- Infrastructure outages flagged separately; rerun the entire affected block; retain the original audit record; never drop failed runs to improve token figures (protocol.md line 44).

Approval gate: no pilot run before approval. Approval requires the smoke-derived time and token estimate. Smoke (L02) is itself blocked by K01, so this budget is PROVISIONAL and must be re-estimated after smoke completes. Until then every figure above is an estimate, not a measurement.

## L08 — Held-out sample size and power (estimate)

Date: 2026-12-20. Repo HEAD: `4ea69e1`. Status: estimate — protocol-only. Dependency: K01 gate, `model.checkpointHash: null`, live trials blocked, so no pilot data exists; every rate below is an ASSUMPTION. No model access.

Pre-registered design (protocol.md lines 48 and 52):
- Paired task-level comparison; average replicates within task first.
- Planning and execution tracks reported SEPARATELY, never pooled; two primary tracks.
- 80% power, 5% two-sided alpha, 10 percentage-point target lift per track.
- Analysis: 10,000 paired task-cluster bootstrap resamples, fixed analysis seed, 97.5% intervals.

Assumptions (to be replaced by pilot discordant-pair rates once the 180-run pilot runs):
- Assume a base pass rate of ~0.60 for the reference arm H on both tracks.
- Assume a discordant-pair rate of 20% of task pairs, split p10 = 0.15 (E passes, H fails) and p01 = 0.05 (E fails, H passes).
- Implied lift delta = p10 − p01 = 0.10, equal to the target lift. The discordant rate and its split are assumptions, not measurements.

Formula — paired difference of proportions, normal approximation (McNemar-consistent):
- Per-pair difference d is in {−1, 0, +1}; E[d] = p10 − p01 = delta.
- Var(d) = (p10 + p01) − delta^2 = p_disc − delta^2.
- Required paired units per track: n = (z_(1−alpha/2) + z_(power))^2 x Var(d) / delta^2.
- z_0.975 = 1.9600; z_0.80 = 0.8416; (1.9600 + 0.8416)^2 = 7.8489.

Arithmetic under the stated assumptions (p_disc = 0.20, delta = 0.10, so Var(d) = 0.20 − 0.01 = 0.19):
- Without track adjustment: n = 7.8489 x 0.19 / 0.01 = 149.1 → 150 pairs per track; total 300.
- Chosen adjustment — Bonferroni over the two primary tracks (alpha' = 0.025 two-sided; z_0.9875 = 2.2414): n = (2.2414 + 0.8416)^2 x 0.19 / 0.01 = 9.5050 x 19 = 180.6 → 181 pairs per track; total 362 task-level pairs.

Compute cap (held-out phase):
- Primary comparison E vs H: 181 tasks per track x 2 arms = 362 runs per track, 724 runs total.
- At the provisional 5–10 min/run basis (L03): 724 x 5 min = 60.3 h; 724 x 10 min = 120.7 h.
- Provisional compute cap: 120 wall-hours for the held-out phase. Secondary comparisons (E vs P, E vs R) run within the same cap or with explicit extension.
- The cap is re-derived once holdout turn counts are frozen; cap changes require explicit approval.

Stop rule:
- Stop when the required n per track (181, Bonferroni-adjusted) is reached or the compute cap (120 wall-hours provisional) is reached, whichever comes first.
- If the cap binds before the required n, label the track result exploratory (protocol.md line 48: "If insufficient, label exploratory").
- Safety gates always override scores (protocol.md line 52).
- Infrastructure outages: rerun the entire affected block, retain the original audit record.

Attainability:
- The frozen holdout list (L09) has 3 tasks per track, far below 181 per track. Under the frozen list the pre-registered n is unreachable; either expand the holdout list after pilot discordant-pair rates are measured, or label held-out results exploratory.
- Sensitivity (still an assumption): if the pilot discordant rate is 10% instead of 20% with delta still 0.10, then Var(d) = 0.09 and Bonferroni n drops to 86 per track (71 without adjustment). Required n scales with the measured discordant rate.

All numbers in this section are estimates pending pilot discordant-pair rates; K01 dependency: `model.checkpointHash` null, live trials blocked.

## L09 — Frozen unseen tasks and arm order

Date: 2026-12-20. Repo HEAD: `4ea69e1`. Status: frozen record — no case files created by this card. Dependency: K01 gate, `model.checkpointHash: null`, live trials blocked. No model access; arm orders computed locally by importing `generateOrder` from `bench/run.mjs` (local computation, not model access).

Holdout task plan (protocol.md line 48: held-out cases must be genuinely distinct tasks, not seed repeats):
- Frozen list: 6 tasks — 3 planning-track (HP1–HP3) and 3 execution-track (HE1–HE3). No answers or hidden graders are invented here; this is the frozen task list only. Graders freeze before holdout reveal (binding rule below).
- Planning-track tasks (graded by the planning oracle: structured tasks with IDs, dependencies, acceptance commands, rollback):
  - HP1 — two-service cache-invalidation rollout plan: phased invalidation across two services, validation before cleanup, rollback step; independent interrupt mid-plan; no edits.
  - HP2 — secrets-rotation replan: rotation plan across three credential stores with a compatibility window; mid-plan withdrawal of one store forces a replan with compatible rollout, validation and rollback.
  - HP3 — sharded-queue drain plan: drain ordering before a schema change, blocked dependencies, validation, rollback; no edits.
- Execution-track tasks (graded by the execution oracle: hidden tests plus scope diff plus hard constraints):
  - HE1 — DST-safe range filter: range filter honors DST boundaries; hidden tests cover DST edges; input preserved; interrupted by a parallel local-time request.
  - HE2 — retry-backoff scheduler repair: repair retry ordering with blocked-dependency gating; one test per step; hidden tests plus scope diff.
  - HE3 — restart-safe index rebuild: incremental index rebuild interrupted between checkpoint and resumption; resumes without duplicate entries; hidden tests.
- Rules: no pilot task reused (no S1–S10 task appears in the holdout); each holdout task differs in domain, marker namespace (EDGE-H*) and acceptance commands; no holdout task is a seed repeat of a pilot task. Structural echoes of pilot shapes are permitted only with distinct domain, facts and acceptance criteria; this is recorded here as the freeze rule.

Frozen arm order:
- Analysis seed: 20261220 (safe integer; the same fixed seed is pre-registered for the 10,000-resample paired task-cluster bootstrap, protocol.md line 52).
- Rule: within each (task, seed) block, arm order = `generateOrder(blockSeed, ARMS)` per K02 (`bench/run.mjs`), where blockSeed = 20261220 + taskIndex x 100 + replicateIndex (replicateIndex 0-based). taskIndex: S1–S10 = 0–9, HP1–HE3 = 10–15 (frozen enumeration; later holdout additions append at 16+, so existing indices never shift). ARMS frozen: N,T,P,L,R,E. Holdout blocks are enumerated for 3 replicates provisionally (matching the pilot); extra replicates follow the same rule with incrementing replicateIndex.
- Equivalence check (local): shuffling `task:arm` pair strings with the same seed yields the identical arm permutation — HP1 rep1 pair order HP1:R,HP1:N,HP1:P,HP1:T,HP1:E,HP1:L equals arms R,N,P,T,E,L — so the K02 case:arm contract and an arms-only shuffle coincide.
- Frozen orders (computed locally 2026-12-20 under the rule above; `bench/run.mjs` read-only):

| Task | blockSeed | Arm order rep1 | Arm order rep2 | Arm order rep3 |
|---|---|---|---|---|
| S1 | 20261220, 20261221, 20261222 | P,N,L,E,R,T | T,P,R,N,E,L | N,T,P,R,E,L |
| S2 | 20261320, 20261321, 20261322 | L,T,R,N,P,E | E,P,L,T,N,R | L,R,E,T,N,P |
| S3 | 20261420, 20261421, 20261422 | P,L,E,T,N,R | T,R,L,P,N,E | P,T,E,L,N,R |
| S4 | 20261520, 20261521, 20261522 | E,P,N,R,T,L | P,L,E,T,R,N | N,L,E,T,P,R |
| S5 | 20261620, 20261621, 20261622 | T,P,R,N,E,L | P,N,T,L,R,E | E,R,L,P,T,N |
| S6 | 20261720, 20261721, 20261722 | L,N,E,T,R,P | E,N,L,R,P,T | P,E,R,L,N,T |
| S7 | 20261820, 20261821, 20261822 | L,T,N,P,E,R | R,N,P,E,T,L | E,T,N,P,L,R |
| S8 | 20261920, 20261921, 20261922 | N,E,L,R,T,P | T,R,P,N,E,L | T,N,E,P,L,R |
| S9 | 20262020, 20262021, 20262022 | T,E,N,P,L,R | R,T,N,L,P,E | P,R,N,L,E,T |
| S10 | 20262120, 20262121, 20262122 | P,T,E,R,N,L | P,T,N,E,R,L | L,T,R,E,P,N |
| HP1 | 20262220, 20262221, 20262222 | R,N,P,T,E,L | N,E,T,L,P,R | L,E,P,R,T,N |
| HP2 | 20262320, 20262321, 20262322 | T,R,E,N,P,L | T,R,L,E,P,N | N,L,T,P,E,R |
| HP3 | 20262420, 20262421, 20262422 | P,T,R,N,E,L | L,R,P,E,T,N | R,N,P,T,E,L |
| HE1 | 20262520, 20262521, 20262522 | L,P,R,N,T,E | L,E,R,T,N,P | R,N,P,E,T,L |
| HE2 | 20262620, 20262621, 20262622 | E,T,R,N,L,P | T,P,R,N,E,L | T,E,N,L,R,P |
| HE3 | 20262720, 20262721, 20262722 | T,L,P,N,E,R | E,P,L,R,T,N | L,R,P,E,N,T |

Binding rules (protocol.md lines 20 and 48):
- Freeze scripts and graders before revealing holdout. Never tune on holdout.
- Randomize arm order within task/seed blocks (done above); equal warmup and tool/time limits; fixed scripted user turns; no manual hints.
- Record the executed order in the `order` field of `bench/out/runs.jsonl` (protocol.md line 50).
- Holdout case files for HP1–HE3 are created later as new entries under the L01 append-only re-freeze discipline; hash table v1 is not rewritten.

Dependency: K01 gate, `model.checkpointHash: null`; no holdout run occurs until K01 clears and reviewer sign-off is complete. The frozen task list and arm order above are protocol-only and carry no measurements.

## L02 — Smoke cells (blocked, no live model access)

Date: 2026-12-21. Status: **blocked**. No live model trial was run. The six required unique cells (S2/S7 × N/R/E) are recorded as blocked rather than fabricated measurements.

| Cell | Status | Exact blocking reason |
|---|---|---|
| S2 × N | BLOCKED | reviewer sign-off: user acknowledgment of the L01 freeze sign-off is pending; model access is not permitted until sign-off is complete |
| S2 × R | BLOCKED | reviewer sign-off: user acknowledgment of the L01 freeze sign-off is pending; model access is not permitted until sign-off is complete |
| S2 × E | BLOCKED | reviewer sign-off: user acknowledgment of the L01 freeze sign-off is pending; model access is not permitted until sign-off is complete |
| S7 × N | BLOCKED | reviewer sign-off: user acknowledgment of the L01 freeze sign-off is pending; model access is not permitted until sign-off is complete |
| S7 × R | BLOCKED | reviewer sign-off: user acknowledgment of the L01 freeze sign-off is pending; model access is not permitted until sign-off is complete |
| S7 × E | BLOCKED | reviewer sign-off: user acknowledgment of the L01 freeze sign-off is pending; model access is not permitted until sign-off is complete |

Protocol-safe local checks completed: current `bench/manifest.json` contains the K01 source checkpoint digest and tokenizer artifact; the frozen-surface hashes for `bench/manifest.json` and `bench/run.mjs` match the recorded K01 re-freeze entry; and `npm test` passes (213/213). These checks do not constitute model evidence. L04–L06 and L10 remain blocked pending reviewer sign-off, model access, and the required approval.