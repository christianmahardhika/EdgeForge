# EdgeForge: what must survive a context cut?

**Final exploratory research report · 22 December 2026**

Source reviewed: `ccd6f017c3776202fec62485786e3a066530dd0c` · [Protocol](protocol.md) · [Hypotheses](hypotheses.md) · [Sanitized Luna records](luna-v3-audit.csv)

**Decision: test a small, read-only evidence brief before adding more memory infrastructure.** The strongest result is that restoring one necessary fact recovered two missed calls in four assisted examples. Repeating the goal did not. We have not shown that a plugin beats native resume, that it improves reasoning, or that it repairs more code. This report closes the exploratory phase, not the confirmatory study. It supersedes interpretations of the Luna wrapper scores as product effects.

## Why EdgeForge exists

When an agent switches from task A to B and back, the latest messages can describe the wrong task. A summary can preserve the goal yet lose the identifier required for the next call. Conversely, perfectly remembered evidence can become obsolete: if B changes a parser, a passing export test from before the change may no longer apply.

EdgeForge should help the agent recover **the fact needed for the next decision, its source, and whether it still applies**. Success means more correct first actions and more solutions that still pass at the end of the session, at a fixed total token budget. A smaller prompt alone is not success.

## 1. Evidence for the direction

The [M01.1 hosted pilot](results.md) compared six representations on the same four related synthetic cases. The table is reconstructed from the committed [trial log](m011.jsonl) using `node docs/research/context-retention/verify.mjs`. Totals are mean input plus mean output per case.

| Representation | Exact calls | Mean input | Mean total |
|---|---:|---:|---:|
| Raw history | 4/4 | 1,631.50 | 2,040.00 |
| Projection and masking | 2/4 | 1,013.25 | 1,319.25 |
| Add goal | 2/4 | 1,039.00 | 1,290.50 |
| Add evidence instead | 4/4 | 1,034.00 | 1,356.50 |
| Goal and evidence | 4/4 | 1,047.75 | 1,337.25 |
| Goal, evidence and next action | 4/4 | 1,057.75 | 1,304.25 |

Evidence alone cost **20.75 more input tokens per case than masking** and restored the two missed calls. Relative to raw history it used 36.6% fewer input tokens. The three-field version used **36.1% fewer total tokens** than raw. These are different comparisons. Extraction was assisted; the cost and reliability of autonomously choosing the fact remain open. Start with evidence alone because the extra fields did not improve observed accuracy. Do not generalize four fixtures to production savings.

[Offline checks](offline-results.md) show that selected mechanisms and graders can distinguish controlled cases. The [OpenCode wire study](native-baseline.md) checked delivery, not task success. Neither is pooled with the hosted pilot or Luna.

## 2. Luna development run and reconciliation

Direct hosted requests via OmniRoute, requested `codex/gpt-6-luna-low`, returned `gpt-6-luna` on all 33 records. The family name alone does not verify the upstream tier. One replicate per cell, temperature 0, requested output limit 2,048. An arm named `native` here is a prompt label, not a native host session. No local Qwen results are included.

- 33 unique H1–H9 keys, 33 parsed responses, 33 stop finishes. All 33 input hashes matched reconstructed prompts. The graded records matched v3 run IDs and content. No new model calls were made for this report.
- 17,280 input + 7,746 output = **25,026 recorded tokens**. Nearest-rank p95 latency: **14,033 ms** (32nd sorted observation). These totals exclude earlier retries, other contract versions and H10. They are not cost per durable success.
- The wrapper assigned 10 PASS and 23 FAIL, none ungraded. Its completion flag only means labels were assigned. The underlying state was incomplete. The 33-cell filter retained the 35-cell manifest digest; the digest does not independently certify the subset. Contracts and grading changed during development. Do not treat iterations as independent replications.

### Hypothesis dispositions

The middle column preserves the historical output of [the wrapper](../../../bench/grade-h1-h9.mjs), not validated behavioral success. See the [prompt catalog](../../../bench/task-catalog.mjs). An invalid measurement is not evidence against the hypothesis.

| ID and contrast | Recorded labels | What the evidence allows |
|---|---:|---|
| H1 · Evidence vs recency | 4/4 | Invalid retrieval test. The prompt supplied the expected answer even to last-k. Restore blind IDs and measure the first action. |
| H2 · Structured vs plain checkpoints | 4/4 | Both arms 2/2 after deriving the variant from the case. No observed advantage. Test correct and refuted prefixes with equal facts. |
| H3 · Revision-aware checks | 1/2 | Only the evidence arm passed the wrapper. Model assertions are not observed rechecks. Compare against actual changed and unchanged files. |
| H4 · Targeted vs generic review | 0/4 | No independently executed before/after repairs. Use hidden counterexamples and include already-correct patches. |
| H5 · Queue continuity | 0/4 | A static stock response does not measure restart. Capture workspace snapshots after each task and verify surviving results at queue end. |
| H6 · Divergence vs raw trace | 1/6 | Only S11-b divergence was labeled PASS. The prompt requested its own success flags. Grade diagnosis before edits and test actual repairs separately. |
| H7 · Discriminating probes | 0/4 | No verified probe → observation → repair sequence. Execute the selected probe on both twins, then compare interpretation with equal observations. |
| H8 · Sparse vs continuous intervention | 0/3 | Timing and harmful reversals need observed events and matched silent controls, not generated counters. |
| H9 · Targeted vs full rechecks | 0/2 | Generated survival fields cannot certify prior work. Independently replay every applicable check at queue end. |
| H10 · Net recovery vs native | 6 text pairs | No valid native comparison. Retire these tasks from confirmation; details below. |

### Why the H10 result is not a 50% recovery claim

HP1, HP3 and HE3 received pass/pass; HP2, HE1 and HE2 received fail/pass (direct baseline first). The mechanical summary is three favorable flips, zero adverse flips and three ties. `(3 − 0) / 6 = 0.50` is net label change per pair, not rescues per baseline failure. Neither ratio estimates product benefit here.

The [planning](../../../bench/oracles/H10-planning.mjs) and [execution](../../../bench/oracles/H10-execution.mjs) graders matched words. A plan can mention a test without running it; a legitimate discussion of secrets can trigger a rejection. The run used separate completions for recorded metadata and graded text. There were no demonstrated native sessions, isolated repairs, hidden test results or rollback records. Do not infer safety from zero adverse labels.

## 3. Verification and reproducibility

Node 22.22.2, Linux, source revision above. The narrower test command missed adapter regressions.

| Command from repository root | Observed result |
|---|---|
| `node docs/research/context-retention/verify.mjs` | Historical pilot replay succeeded |
| `node --test bench/*.test.mjs bench/oracles/*.test.mjs` | 193/194 passed |
| `node --test $(git ls-files '*.test.mjs')` | 264/267 passed, tracked test files |
| `npm test` | 266/269 passed in the lab checkout, including two extra local tests |

**Three failures remain.** `bench/adapters/h1-local.test.mjs` detects the withheld ID in last-k. `bench/adapters/h3-h4-local.test.mjs` expects local Qwen but receives the hosted Luna model ID. `bench/tokenizer.test.mjs` lacks the local Strata tokenizer artifact. The first two require a benchmark fix; the last is an environment prerequisite. No release gate passed by excluding them.

The CSV supports recounting the labels, usage and latency, not replaying private responses. Raw text, credentials and machine-specific paths are excluded. Local source fingerprints (SHA-256):

- `codex-h1-h9-graded.json`: `98c60c704fef7945d2e2916b84afad7b323bcba5fedb52b2b4825a66925512bf`
- `h10-pairs.jsonl`: `1d3bbfc05fcfa4777c5292a2f2337a4a02a42f6936a832e001d99507eb6d0c7d`

## 4. Product decision and next experiment

1. **Repair measurement first.** Isolate hosted and local adapters. Freeze scope and contracts before running. Keep answers out of prompts. Bind one response to its usage and independent grade. Missing evidence must block completion.
2. **Test the smallest intervention.** Use existing CMP Markdown, explicit task identity and a source reference. On return, mark changed or unknown dependencies unverified and suggest one check. Do not edit, replace history or require another model call. Compare clean A, interrupted A→B→A and assisted recovery without supplying the solution. If clean and assisted runs also fail, investigate reasoning or tools before adding memory.
3. **Prove incremental value.** Compare stock and tuned native resume, ordinary maintained notes and the optional brief on matched isolated tasks. Charge upkeep and retries. Freeze the strongest control and one challenger before fresh blind planning and execution trials. Randomize order, cluster by independent task or queue and report uncertainty, harms and failures separately per host/model.

Apply the [predefined decision rules](protocol.md): quality requires at least 10 percentage points of lift with a positive interval lower bound and no higher total tokens per success at equal cap. Efficiency requires a pass difference lower bound of at least −2 points, at least 20% lower input and total tokens per success, and both cost-ratio upper bounds below one. History corruption, leakage or changed permissions veto promotion.

**If native resume suffices, add nothing. If ordinary notes match the benefit, ship a template.** Build the optional brief only for a measured gap. No current result justifies a mandatory controller, a graph, or a general claim about small models.
