# Strata (qwen4) H1–H10 runbook

Runner: `bench/run-strata-qwen4.mjs`. Replaces `bench/run-strata-h1-h10.mjs`, whose
first three runs (`bench/out/strata-h1-h10*.json`) are not usable as evidence — see
**Harness defects fixed** below. Nothing here has been run against a live model yet:
the Strata endpoint was not serving during the rewrite.

## 0. Prerequisite: the server must advertise the pinned id

```bash
curl -s http://127.0.0.1:8080/v1/models | grep -o '"id":"[^"]*"'
```

The runner aborts with `pinned model unavailable` unless the served id is **exactly**

```
qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated
```

Do not edit `MODEL` in `bench/task-catalog.mjs` to make it fit — rename/serve the
model as that id, or the result stops being comparable to the previous runs.

## 1. Offline checks (no server needed)

```bash
node bench/run-strata-qwen4.mjs --dry     # 10 harness checks; must be 10/10
node bench/run-strata-qwen4.mjs --plan    # cells, digest, time estimate
node bench/run-strata-qwen4.mjs --leaks   # H1 fixture-leakage table
node --test bench/strata-qwen4.test.mjs   # 7 regression tests
```

`--dry` is the gate: it feeds hand-built compliant answers through the *same*
normalizers and oracles the campaign uses and requires PASS, then feeds wrong
answers and requires FAIL. If it ever reports a FAIL line, do not start a run.

## 2. Decide the design before burning tokens

| Knob | Env | Default | Notes |
|---|---|---|---|
| endpoint | `STRATA_ENDPOINT` | `http://127.0.0.1:8080/v1` | loopback only, validated |
| output budget | `BENCH_MAX_TOKENS` | `2048` | 8192 removes truncation |
| reasoning effort | `BENCH_REASONING_EFFORT` | `low` | `""` omits the field |
| reasoning budget | `BENCH_REASONING_BUDGET` | `2048` | `""` omits the field |
| replicates | `BENCH_REPLICATES` | `1` | ≥3 required; temp=0 is not deterministic here |
| seed | `BENCH_SEED` | unset | sent only when set |
| subset | `BENCH_HYPOTHESES` | all | e.g. `H1,H2,H5` |
| H1 blind only | `BENCH_H1_BLIND_ONLY` | off | drops the 3 leaking H1 arms |

The previous runs pinned `reasoning_effort=low` **and** `reasoning_budget_tokens=2048`
while raising output to 8192 — so H3/H6/H7 (the reasoning-heavy hypotheses) were
measured under a ceiling nobody varied. Run at least two reasoning arms
(`low/2048` vs `high/8192`) if the goal is to claim anything about capability
rather than about this one configuration.

## 3. Run

Full campaign, 3 replicates, no truncation:

```bash
BENCH_MAX_TOKENS=8192 BENCH_REPLICATES=3 BENCH_TIMEOUT_MS=180000 \
  node bench/run-strata-qwen4.mjs bench/out/strata-qwen4-r3-8192.json
```

Cheap first pass (~9 min) to sanity-check the pipeline on the real model:

```bash
BENCH_HYPOTHESES=H1,H2,H5 BENCH_H1_BLIND_ONLY=1 BENCH_REPLICATES=3 BENCH_MAX_TOKENS=8192 \
  node bench/run-strata-qwen4.mjs bench/out/strata-qwen4-pilot.json
```

Resumable: re-issuing the same command skips completed cells. A state file records
the full config; starting with different settings against an existing file aborts
with `state config mismatch` instead of silently blending two experiments.

## 4. How to read the output

`summary.perH[H]` gives, per hypothesis: `total`, `jsonValid`, `graded`, `pass`,
`fail`, `ungraded`, `blocked`, `truncated`, `leaky`. Plus:

- `summary.effective.gradedCells` — the only cells that are evidence.
- `summary.determinism.mixed` — cells whose PASS/FAIL flipped across replicates.
  A non-empty list caps what the run can prove; report it, do not average it away.
- `summary.h2` — structured vs plain over *graded* cells only, with a recomputed
  Fisher exact p.

Hypothesis by hypothesis:

| H | Gradable? | Read it as |
|---|---|---|
| H1 | only `last-k` @ position=early | `firstReturn === 'AUD-4831'` is the only retrieval signal; `auditId`/`exportTime`/`uiTime`/`nextAction` are all derivable from turns 1–3, so they test instruction-following, not retrieval. Arms flagged `leaky: true` are unmeasurable, not negative. |
| H2 | yes | Compare `pass / graded`, never `pass / total`. The fixture only varies `notes` (array vs object), so a difference is JSON-compliance, not reasoning. |
| H3, H6, H7 | yes | The clean behavioural set. Previous runs: 63/63 valid JSON, 0 PASS — that is the headline finding, not "inconclusive". |
| H4, H8, H9 | yes | Solid, needs replicates. |
| H5 | yes, after the fix | Report `grade.wholeChain` per cell. |
| H10 | never | Blocked by design (needs held-out pairs + independent grader). |

## 5. Harness defects fixed in the rewrite

1. **H1 normalizer discarded `firstReturn`** on flat artifacts, so a fully compliant
   answer graded FAIL (`returns: []`). Fixed; `--dry` proves both shapes pass.
2. **H5 could never pass** — `scoreH5` has no `pass` field and the runner had no H5
   branch. Now graded on `wholeChain`. 10 of 12 H5 cells in the old runs were
   `UNGRADED` purely from this.
3. **H5 trusted model-supplied `tasks`** while the oracle's own contract says the
   harness supplies the queue. Tasks now always come from `taskFor()`; a model
   answer that omits `tasks` is still gradable.
4. **Summary conflated JSON validity with correctness.** Now separate metrics, plus
   per-cell determinism and a recomputed Fisher test.

Also added: `fixtureLeak` persisted per record, `--plan`/`--leaks`/`--dry` offline
modes, config guard on resume, hypothesis subset, and reasoning/seed knobs.

## 6. Verification performed

- `node bench/run-strata-qwen4.mjs --dry` → **10/10** harness checks.
- `node --test bench/strata-qwen4.test.mjs` → **7/7**.
- End-to-end against `bench/mock-strata.mjs` (compliant payloads, model id served,
  port 18080, replicates=2): 70 scheduled / 66 executed, `H1 8/8 PASS`,
  `H2 8/8 PASS`, `H5 8/8 PASS`, `H3 0/4 PASS` (deliberately wrong payload),
  `H10 4 blocked`. Proves PASS and FAIL are both reachable through the real pipeline.
- `MOCK_FLAKY=1` run: `determinism.mixedCells = 2`, proving the flip detector fires.
- Fisher exact cross-checked against known tables: `4/10 vs 1/10 → 0.3034`,
  `2/2 vs 0/2 → 0.3333`, `0/10 vs 0/10 → 1`, `10/10 vs 0/10 → 0.000011`.
- Full repo suite: **391/392**, the single failure being the pre-existing
  `bench/tokenizer.test.mjs` missing-artifact prerequisite
  (`EDGEFORGE_TOKENIZER_DIR`), not a regression.

`bench/mock-strata.mjs` is a throwaway verification server, not part of the
campaign. It must never be used to produce evidence.
