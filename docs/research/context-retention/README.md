# EdgeForge research: what must survive a context cut?

[Final exploratory report · 2026-12-22](final-report.md) — H1–H10 findings, test failures, and the decision on what to build next.

**2026-12-20 · exploratory hosted pilot · not a release benchmark**

Keep the smallest piece of evidence needed to resume a task, not necessarily the latest tool output. In four paired fixtures, keeping the export audit ID matched raw history on exact calls while using **36.6% fewer input tokens** on average. Repeating the goal did not rescue a missing ID. This is a reason to test evidence selection, not proof that a graph or plugin beats OpenCode.

[M02–M08 mechanism checks](series/README.md) · [M01 results and hypotheses](results.md) · [Research plan and sources](plan.md) · [EdgeForge design](../../design/cmp.md) · [Native evaluation protocol](../../bench/protocol.md)

## Next: small-model reasoning and solution quality

[Offline controls and reproduction](offline-results.md) · [Native baseline status](native-baseline.md)

[Continuous campaign and completion gates](campaign.md) · [H1–H10 task breakdown](hypotheses.md) · [Research-to-design protocol](protocol.md) · [Literature review and BibTeX](evidence.md)

These are proposed comparisons, not new benchmark results. Start with native behavior and test only the remaining gaps.

## What is reproducible here?

Run from the repository root with Node 22+:

```sh
node docs/research/context-retention/verify.mjs
```

The verifier regenerates the [15 offline measurements](offline.txt), checks fixture order and archived scores for [M01](m01.jsonl) and [M01.1](m011.jsonl), then prints means. It makes no network calls. The data are synthetic test inputs and measured provider responses, not production conversations. No local gateway configuration is needed. The original live probes are not part of the plugin or this offline check.

**Provenance.** Experiments used [33666fc](https://github.com/christianmahardhika/EdgeForge/tree/33666fc08bb5bfd6c91b78185d079be2753c18e3) and the real `src/project.mjs`. The generators read from the current checkout, so verify against that projection and S2 fixture if subsequent changes alter results. M01.1 uses its own synthetic cases. None of these runs uses the OpenCode runtime or the local Qwen checkpoint. Do not append them to the frozen native trials.

## Local research agents (OpenCode V2)

Select `cmp-research` (use `/reload` if needed). Ask: **“Check local models on port 8080 and propose one M01.1 control. No generation.”** For a new study, ask for an H6 or H7 design against the proposed S11 twins. S11 has offline fixtures and graders. The direct runner below supports only M01.1; it does not run S11 or establish native recovery.

For offline work, `cmp-research` delegates fixtures, graders and tests to `cmp-builder` and reviews the changes before full-suite verification. Only `cmp-tester` handles model discovery and approved probes. Agent shell permissions restrict commands, not what test code can do: use a trusted checkout. All three inherit your OpenCode session model unless configured otherwise; use a local session model too if the orchestration must stay offline. The **subject** is selected separately by exact server ID. Only use a trusted checkout and a local OpenAI-compatible server without forwarding. From the repository root:

```sh
node docs/research/context-retention/local.mjs check
# After approval, replace MODEL_ID with a listed ID; this sends one synthetic request.
node docs/research/context-retention/local.mjs run MODEL_ID 0 raw 8080
```

`check [port]` only lists models. `run MODEL_ID K ARM [port]` accepts case 0–3 and one arm (`raw`, `M`, `G`, `E`, `GE`, `GEN`). Compare the same case across arms in separate approved calls. The runner uses the M01.1 contract below, scores the proposed call without executing it and appends sanitized attempts to ignored `bench/out/local-m011.jsonl`. `visible` means the audit ID was present, not that the model used it. `abstained-id` records UNKNOWN, not necessarily justified abstention. Exit 0 means measured (check `pass`); 1 means blocked; 2 means invalid arguments. No redirect, automatic retry or hosted substitution.

This is a direct local pilot, **not** a native OpenCode trial. A matching model ID does not verify weights or backend routing. Keep results separate from archived hosted runs and `bench/out/runs.jsonl`.

## Replication contract

- `node docs/research/context-retention/m01.mjs` emits the five initial message arrays plus the later manual control. Replay indices `0,1,2,3,4,2,4,5` for the recorded order. `node docs/research/context-retention/m011.mjs` emits the 24 paired inputs in order (seed 7021). Send **only `messages`** from each row; `expected` is grader metadata.
- Hosted route: `openrouter/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` via OmniRoute chat completions. Request `temperature: 0`, `max_tokens: 2048`, `stream: false`, `x-omniroute-no-memory: true`. Only `record_zone` was offered. Historical read calls are synthetic. No tool choice forced. Record the response model; the provider backend, weights and network were not independently pinned.
- Tool schema: `type: function`, name `record_zone`, object parameters in order `zone` (string), `schema_change` (boolean), `audit_id` (string), all required. In M01.1 replace `zone` with `timezone`. No descriptions or enums. Score a single matching call with exactly the expected fields and values. A correct abstention when data is hidden still fails exact completion; distinguish it from fabrication.
- JSONL fields: `inp` and `gen` are provider prompt and completion tokens, `seconds` is client wall time, `bytes` is compact JSON body size, not wire bytes. M01 retains field-level checks rather than full arguments; only later probes logged `zoneValue`. M01.1 records synthetic arguments, expected values, case `k`, invocation index `i`, first task (`0` export, `1` UI) and whether the audit appeared late. Blank evidence is never treated as a success.
