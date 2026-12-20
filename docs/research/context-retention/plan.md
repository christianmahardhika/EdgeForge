# Research plan and source map

[Observed results](results.md) · [Replay](README.md)

**Question:** Can a local, training-free context policy help a small model resume interrupted work more reliably than a simpler host configuration at the same budget? Separate retrieval failures from failures to use visible facts. A smaller request alone is not success.

## Sources → decisions to test

These are proposed adaptations, not replicated paper results. M01 and M01.1 have hosted results. [M02–M08](series/README.md) have offline checks only; the hosted run was rate-limited.

| Study | Source | What EdgeForge should take from it | Falsification or comparison |
|---|---|---|---|
| Foundation | [Robin Syihab, Context Memory Path](../context-memory-path.md) · [attribution](../references.md) | Keep navigable task identity, bounded waypoints and recoverable history; do not treat a flat summary as a path map. | Test return fidelity against native resume. The repository cites an excerpt. |
| M01 | [The Complexity Trap](https://arxiv.org/abs/2508.21433) | Use simple observation masking as a serious low-cost control. | Reject extra machinery if masking matches quality and spend. |
| M02 | [Beyond Compaction: Structured Context Eviction](https://arxiv.org/abs/2606.11213) | Classify dependencies and distinguish durable artifacts from unique observations before eviction. | Compare dependency rules with recency at matched budgets. |
| M03 | [Context-Folding](https://arxiv.org/abs/2510.11967) | Return a verified subtask outcome instead of every intermediate read. | Compare explicit folding with the same plan without folding. Do not assume trained FoldGRPO gains transfer. |
| M04 | [Lost in the Middle](https://arxiv.org/abs/2307.03172) | Separate visibility from use by moving identical evidence. | Randomize beginning, middle and end at equal length. |
| M05 | [MemGPT](https://arxiv.org/abs/2310.08560) | Use recoverable external state and explicit reloads. | Count successful restores, stale reads and reload costs against always-inline notes. |
| M06 | [SWE-MeM](https://arxiv.org/abs/2606.28434) | Compare agent-requested memory operations with deterministic policies. | Charge extra inference and tool calls. This proposal does not reproduce its training method. |
| M07 | [LongMemEval](https://arxiv.org/abs/2410.10813) | Track revisions, superseded facts and appropriate abstention. | Score stale answers, unsupported guesses and justified unknowns separately. |
| M08 | [SWE-Interact](https://arxiv.org/abs/2606.30573) | Reveal requirements over multiple turns; grade the resulting workspace. | Compare with complete upfront specs using the same hidden acceptance tests. |

## Next: M02, proposed before running

**Hypothesis:** preserving only live dependencies and non-reconstructible evidence reduces wrong resumptions relative to last-two masking, without increasing stale decisions. If the same facts are visible but the model still fails, test placement before expanding storage.

1. Freeze unseen tasks before running. Include a superseded delimiter, a changed file revision, two sibling tasks with conflicting IDs, a nested dependency and a missing fact that requires abstention. Counterbalance evidence position and task order. Hide graders from the model.
2. Compare raw, recency, dependency-only, evidence-only and combined retention. Use byte/token-budget FIFO only if it actually differs from a fixed observation count; otherwise merge controls. Add a matched-visibility control that keeps the same required facts without waypoint repetition. Charge extraction and reload costs. No answer-specific regex in the primary arm.
3. Preserve tool pairs, current request, host rules and recoverable history. Never discard the only source of an unresolved fact. When provenance is ambiguous, abstain or reload rather than inventing a replacement. Invalidate evidence when its source revision changes.
4. Pair runs by task and seed. Record visibility before generation, exact completion, correct abstention, stale reuse, violations, token spend per success and wall time. Report paired discordances and failures. Stop on cross-session leakage, authorization drift or history corruption.
5. Before adoption, compare against tuned native OpenCode and plain notes under the [existing protocol](../../bench/protocol.md), with [documented host settings](https://opencode.ai/docs/config/#compaction) verified for the installed version. Use the [native differential](../../../bench/out/native.md) separately from this hosted track. Keep Qwen and hosted results separate. Apply the protocol’s held-out decision gates; prefer the simpler solution if equivalent.

**Design implication:** a candidate waypoint needs a fact, its source revision, the task that requires it and a way to reload it. Test that contract in Markdown before indexing. Defer semantic retrieval until a measured lookup failure warrants it.
