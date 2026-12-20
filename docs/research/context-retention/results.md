# Hypotheses and observations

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
