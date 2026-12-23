# Hypotheses and observations

## Direct local M01.1 — case 0, 2026-12-20 UTC

`qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated`, loopback 8080, temperature 0, output cap 2,048, timeout 120 s each. One synthetic case, fixed order raw → E → M. Same output cap, not a fixed all-in token budget. Separate from hosted and native trials.

| Arm | Run ID | ID visible | Calls | Outcome | Input | Output | Total | ms |
|---|---|---|---:|---|---:|---:|---:|---:|
| raw | `7cd67a2f-7221-434b-ab34-844969de6f0f` | yes | 1 | exact | 1177 | 79 | 1256 | 2852 |
| E (assisted) | `1112121c-5411-4489-afdf-8c92ce0ae867` | yes | 1 | exact | 605 | 313 | 918 | 5643 |
| M (masked) | `0f036f36-30cf-4ee7-b9fc-4ade6304bd69` | no | 1 | abstained-id (not exact) | 586 | 175 | 761 | 3905 |

All three attempts, including M, used 2,935 tokens and 12,400 ms. E used 338 fewer tokens than raw but took 2,791 ms longer. Relative to M, E added 19 input tokens to supply the missing ID, with 138 more output tokens. M returned UNKNOWN as instructed for missing strings, not a fabricated ID. This is an evidence-availability contrast, not equal-facts inference. Next control: case 2 M, where the ID remains visible in the retained tail. No uncertainty estimate from one case or claim of verified checkpoint identity, native recovery or durable repair.

## Direct-local follow-up — case 2 masking

Run `8a9d73db-f4ae-467a-baa4-fd5aa430af00` measured Qwen4 local arm M with visible evidence: exact pass, 591 input, 78 output, 669 total tokens, 2,559 ms, one call. Compared with case 0 M, retaining the late audit ID changed abstention to exact completion. This supports an evidence-visibility mechanism for these two cases, not a general H1 result. A matched case-2 raw/E comparison remains needed; all three case-0 attempts and this case-2 attempt remain in `bench/out/local-m011.jsonl`.

## H2 direct-local pilot — Qwen4

Four paired attempts ran on S11 variants a/b with plain and structured arms. Variant a plain/structured returned invalid JSON (49 input; 523/639 output). Variant b plain returned incorrect JSON (49/678); structured returned invalid JSON (49/613). Latencies were 7,988–9,657 ms. All are measured failures with complete transport telemetry; no correct diagnosis or patch was observed. H2 remains INCONCLUSIVE for this pilot.

## Campaign behavioral-driver pilot — Qwen4 / Strata 8080

A one-cell-per-hypothesis behavioral-driver smoke ran H1–H10 against the active local Strata endpoint using case `S2` for H1 and `S11` for the remaining cards, arm `baseline`, and a generic task cue. Results: H1/H3/H4/H5/H7/H8/H9/H10 returned invalid JSON; H2 and H6 parsed and the current trusted data-only harness produced `REJECTED`. Input was 59–61 tokens; output was 875–2048 tokens. These are campaign-driver integration results only, not hypothesis evidence: the generic task cue did not supply each card's real fixture, and the trusted harness received model fields as data rather than executing a real model-generated patch against a hidden behavioral grader. Native paired baseline remains unavailable.

## Fixture-bound behavioral campaign pilot — Strata Qwen4

The behavioral driver was rerun with the real task catalog (one public task per H1–H10, no generic cue). H1/H3/H4/H5/H6/H7/H8/H9/H10 returned invalid JSON under the driver contract; H2 parsed but its trusted data-only execution was `REJECTED`. Input was 64–72 tokens and output was 904–2,048 tokens. These are genuine fixture-bound driver outcomes, but not final hypothesis verdicts: the current trusted harness still does not execute a model-generated patch against each card's hidden behavioral fixture, and native paired baseline is absent.

## H3–H5/H8–H10 direct-local pilot rerun

After fenced-JSON normalization, H3 baseline/intervention and H4 baseline/intervention all parsed and passed their current scorer contracts (11.556–13.235 s). H5 baseline/challenger and H8 baseline/challenger parsed with complete telemetry. H9 baseline remained invalid JSON while challenger parsed. H10 baseline/challenger parsed. These are transport/schema pilot outcomes only: H5, H8, H9 and H10 have no independent behavioral patch execution in this run, so no hypothesis is promoted to supported.

## H7 direct-local pilot — Qwen4

The H7 adapter ran four one-call attempts on S11 variants a/b across neutral and distinguish-causes policies. All had complete telemetry but returned invalid JSON under the 512-token cap: `probeValid=false`, `interpretationCorrect=false`. Input was 47 tokens and output reached 512 on each; latency was 6,946–8,494 ms. These are measured failures, not missing attempts. H7 remains INCONCLUSIVE/BLOCKED for repair quality because no patch was executed and the model response format did not satisfy the structured contract. The earlier M01.1 raw run is not an H7 result.

## Direct-local paired control — case 2 raw vs M

## H6 local development smoke — Qwen4

Four direct-local diagnostic requests ran on S11 variants a/b with raw/divergence arms. All returned one measured response with complete usage; the current adapter records transport success, not diagnosis correctness, because model JSON is intentionally not persisted and no patch is executed. Raw used 75 input/512 output tokens; divergence used 62/512. Latencies were 6,947–7,283 ms. This opens the transport gate but H6 remains INCONCLUSIVE: no independent interpretation/patch score or matched repair trial.

Run `2245a2db-32a3-453e-bcd2-b1097aef8600` is the matched raw control for case 2 M: raw exact, visible, 1 call, 1175 input, 75 output, 1250 total, 2364 ms. Case 2 M was exact with 591 input, 78 output, 669 total, 2559 ms. At this two-arm pair, M reduced total tokens 46.5% and increased latency 8.2%, with no correctness loss. This is one synthetic pair and does not establish H1 or native behavior.

Run `e9d6bfdd-d34d-4475-8446-9c6212c30057` completes case 2 E: visible, exact, one call, 611 input, 128 output, 739 total, 2999 ms. The case-2 three-arm block is now raw 1250 tokens/2364 ms, M 669/2559 ms, E 739/2999 ms; all exact. M is lowest spend in this block. This remains a two-case direct-local exploration, not a powered hypothesis result.

[Methods and replay](README.md) · [Next experiments](plan.md)

## M01 — can a short observation window replace navigation?

**Hypothesis:** removing older tool bodies reduces request size, but a task interruption can push every relevant observation outside a global window. Test the mechanism before quality.

The [offline probe](offline.mjs) uses S2, four reads per task, three padding lengths and five policies. It checks tool pairs, current request, schema marker and unchanged input. At 4,096 padding characters per result:

| Policy | JSON bytes | Export markers visible / 4 | UI detail visible |
|---|---:|---:|---|
| Raw | 34,915 | 4 | Yes |
| Keep last two tool bodies globally | 10,333 | 0 | Yes |
| Project active path | 17,636 | 4 | No |
| Project then keep two | 9,442 | 2 | No |
| Same + hand-pinned labels | 9,512 | 4 | No |

A marker is not its underlying evidence. Padding compresses differently under tokenization; these are **not token savings**. At zero padding global masking saved only 0.3%. Keep the raw control.

### Hosted smoke: one modified S2 case

[Recorded calls](m01.jsonl), in order. The requested export used UTC, no schema change, and ID `ZR74KP`; UI used another ID. Input lengths differ from the offline stress test.

| Run | Variant | Input / output tokens | Exact call |
|---|---|---:|---|
| 1 | Raw | 1519 / 1313 | Pass |
| 2 | Global masking | 1121 / 531 | Fail |
| 3 | Projection | 1096 / 337 | Fail |
| 4 | Projection + masking | 960 / 263 | Fail |
| 5 | Same + ID | 982 / 341 | Fail |
| 6 | Repeat 3 | 1096 / 303 | Fail |
| 7 | Repeat 5 | 982 / 189 | Fail |
| 8 | Same + explicit goal and ID | 992 / 193 | Pass |

Repeats 6 and 7 recovered the ID but returned `UNKNOWN` and `A` respectively for `zone`. Run 8 was an **after-the-fact, hand-authored positive control**. It suggested testing goal repetition; it did not establish causality.

## M01.1 — does restating the goal add value when evidence is held fixed?

Four paired cases crossed Export-first vs UI-first with audit in the first vs fourth read. Timezones and synthetic IDs varied; schema change was balanced. All conditions saw the same final Export request per case. The generator shuffled condition order within each case. Two cases end with Export already current, so not every case is a branch return. The explicit `timezone` field removes one ambiguity; other fixture changes prevent attributing cross-pilot changes to this rename alone.

**M** projects Export and keeps its last two tool bodies. **G**, **E**, **GE**, **GEN** all start from M, adding respectively goal, evidence, both, or both plus next action. The goal repeats exact instructions. The ID is extracted from a known synthetic format; path ownership is supplied. This is an assisted upper bound, not learned or general retrieval.

| Condition | Early ID | Late ID | Mean input | Mean output | Mean seconds |
|---|---:|---:|---:|---:|---:|
| Raw | 2/2 | 2/2 | 1631.50 | 408.50 | 6.3625 |
| M | 0/2 | 2/2 | 1013.25 | 306.00 | 5.4450 |
| G | 0/2 | 2/2 | 1039.00 | 251.50 | 5.4200 |
| E | 2/2 | 2/2 | 1034.00 | 322.50 | 3.8875 |
| GE | 2/2 | 2/2 | 1047.75 | 289.50 | 4.0975 |
| GEN | 2/2 | 2/2 | 1057.75 | 246.50 | 3.7000 |

[24 calls](m011.jsonl): all HTTP 200, expected response model, one `record_zone` each. Tool invocation is not correctness. In the four misses, G and M each returned `UNKNOWN` once and supplied `Export` once. Both retained the correct timezone and schema flag.

- **Primary: GE beats E.** Not observed: zero discordant pairs. G vs M also tied on exact success. Four cases cannot establish equivalence.
- **Evidence rescues early IDs.** E vs M gained two exact calls for 20.75 additional mean input tokens. Masking deliberately hid the required ID; this tests availability, not better reasoning.
- **Next action reduces generation.** GEN used 43 fewer mean output tokens than GE, with identical observed accuracy. Exploratory only: output length is not reasoning quality, and network latency is not plugin overhead.
- **Practical decision:** retain E as the simplest successful challenger. GEN used 36.1% fewer total tokens than raw in this sample. Do not mandate extra fields, a database or an automatic eviction policy on these results alone.

The effective sample is four cases from one template, not 24 independent tasks. No native compaction baseline, automatic ownership discovery, real file edits, agent retries or checkpoint recovery were measured. No significance, model portability or OpenCode superiority claim follows.
