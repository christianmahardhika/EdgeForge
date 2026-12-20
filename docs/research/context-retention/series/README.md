# M02–M08: retention mechanisms and hosted pilot design

**2026-12-20 | Offline results only.** [Source papers and planned comparisons](../plan.md) · [Measured output](mechanics.txt) · [Gateway incident](runs.jsonl)

The first Nemotron Free request returned HTTP 429. The batch stopped: one blocked attempt, 55 unattempted, **zero graded cases**. A `blocked` field overrides the default `passed: false`. No paid fallback, model substitution or imputed responses. These checks are not the OpenCode integration, a reproduction of the papers, or a Qwen benchmark.

## M02 — What is safe to drop?

Hypothesis: source revision and task dependencies each eliminate a different class of wrong record. Test all arrival orders of **two** small record sets. One contains a live export result, a revoked result and two distractions (24 orders); the other requires parent and leaf results, with the same three distractors (120 orders). Each policy gets the same order. A hit means all required facts remain available, not that a model used them. Stale visibility is counted separately and can overlap a hit.

| Policy | Complete evidence / 144 | Stale visible / 144 | Mean records |
|---|---:|---:|---:|
| Raw | 144 | 144 | 4.83 |
| Last two arrivals | 24 | 60 | 2 |
| Last two matching dependency keys | 64 | 104 | 2 |
| Latest two arrivals at current revision | 36 | 0 | 2 |
| Current revision and dependency | 144 | 0 | 1.83 |
| Same selection padded with unrelated current records | 144 | 0 | 2 |

**Interpretation:** dependency-only filtering can *concentrate* stale facts. For example, a revoked export and its replacement share the same key. Recency alone cannot distinguish source revision from arrival order. Compare after revision validation, not before. The hybrid has perfect metadata supplied by the fixture; its result is a construction check, not a generalization estimate. These are orderings, not 144 independent tasks. Equal record counts do not imply equal tokens.

**Counterexample:** with three required records and two slots the hybrid returns three. It is not a deployable budget enforcer. Before adoption, report overflow or reload in stages, never silently trim a required dependency. Test unknown ownership and conflicting revisions before enabling automatic eviction. No raw API history was removed.

## Other research questions

| Study | Hypothesis and offline observation | What remains unproven |
|---|---|---|
| M03 Folding | A verified output can replace distractors. Keeping the one typed verified line reduced compact JSON from 2,208 to 128 bytes in both fixtures. | Whether a real subtask can be folded without losing constraints, including extraction cost. This uses known labels, not a learned summarizer. |
| M04 Placement | Position might affect recall. The same 81 entries at offsets 0, 40 and 80 produced equal 2,208-byte messages for each ticket. | This verifies controls, not recall or token equality. Measure with the target tokenizer and longer contexts. |
| M05 Restore | Reopen a JSON snapshot in a fresh Python process. One current revision restored and one stale revision refused. | Test crash-safe writes, permission boundaries and native session recovery. The hosted replay merely supplies an extra restored message. |
| M06 Policy | With perfect validity labels and successful reloads, on-miss required 216 reads versus 324 always, neither unresolved. Never-load left 216 unresolved. | Exact enumeration of 81 four-event sequences, not measured agent choices. Compare charged tool calls with inline context. |
| M07 Updates | The revision filter abstained on missing, conflicting or tombstoned values and retained the current value in seven ordering checks. | Test model abstention and stale use with natural-language revisions across sessions. |
| M08 Changed requirements | Executing a bounded CSV configuration against a quoted-field oracle accepted two correct configs and rejected ten alternatives. | This checks the grader, not autonomous file edits or an interactive user simulator. Hosted evolving inputs are scripted messages in one request. |

## Reproduce or extend

From this directory, Python 3.10+ standard library only. `python3 -B mechanics.py` is offline. Compare stdout with `mechanics.txt`. The two scripts are research-only; no plugin dependencies change.

`pilot.py` defines 56 scheduled conditions: M02 has five cases × six arms; M04 has two × three; each other study has two × two. Within-case order uses seed 907; fixture seed 724. The M02 revision arm is a metadata proxy, not a full evidence extractor. The matched arm pads to two when possible. Missing expected values use UNKNOWN. M06 permits one extra load round; the maximum is 58 requests. `visible` refers to initial messages before any restore. Count token spend over all `calls`. `passed` requires exact submission and additionally the CSV check for M08.

For an authorized fresh replication only, supply `OMNI_KEY` via the environment and run `python3 -B pilot.py --live` against loopback OmniRoute on port 20129. The runner now writes a new `replication.jsonl` exclusively and exits nonzero on any blocker. Never commit credentials or unreviewed provider output. The archived first attempt used the same schedule and stopped on quota. The endpoint is pinned to the free Nemotron route with a 1,024 completion limit, not the M01 limit. Do not pool tracks. Do not retry until quota is available.

**Decision:** keep these probes isolated. No promotion to the runtime. Next gate: matched evidence visibility, realistic dependency discovery and native comparisons under the [benchmark protocol](../../../bench/protocol.md). Report failures as well as savings.
