# M decision verdict

Date: 2026-12-21
Status: **INCONCLUSIVE** — no decision about comparative benefit is supported by the current repository evidence.

## Evidence boundary

The repository contains local runtime differential evidence for B09–B16 and D01–D18, unit tests, frozen protocol material, and blocked L smoke cells. It does **not** contain an executed paired M-trial dataset with per-task outcomes for arms H/E/P/R/L, so no lift, interval, denominator, p95 spend, or rubric decision is computed here. `bench/out/trials.md` explicitly records all six L02 smoke cells as `BLOCKED`; its protocol estimates are not measurements.

## Integrity exceptions and safety gates

- **L02 / live trial gate:** S2×N/R/E and S7×N/R/E are recorded BLOCKED because user acknowledgment of the L01 freeze sign-off is pending and model access is not permitted until sign-off is complete (`bench/out/trials.md`, L02).
- **No paired trial denominator:** there are no executed M-track task pairs or replicate-level outcome rows in the repository. The frozen holdout plan has only three tasks per track and is not an executed sample.
- **Protocol estimates are not measurements:** L03/L08 arithmetic uses assumptions/provisional timing; it cannot supply M02/M03/M08 results.
- **Provenance caveat:** the manifest checkpoint digest identifies the source GGUF, not the served composite; this is recorded as a caveat, not evidence of comparative quality (`bench/manifest.json`).
- **Native/runtime scope limits:** B and D reports are mechanism/feasibility evidence, not task-success comparisons. D16 records native-summary B-detail contamination, so summary-mode filtering is not proven (`bench/out/hooks.md`).
- **Host/harness deviations:** the native lane used serve+HTTP because `opencode run --standalone` stalled; this is documented in `bench/out/native.md` and does not create M trial results.

No unsupported external capability probe or fabricated metric was used.

## M01–M09 audit

| Card | Verdict | Evidence / blocked reason |
|---|---|---|
| M01 | **[x]** | Integrity exceptions and failed/blocked gates are listed above, with citations to repository evidence. |
| M02 | **[ ] BLOCKED** | No execution-track E-vs-H paired outcomes or denominator; no interval can be calculated. |
| M03 | **[ ] BLOCKED** | No planning-track E-vs-H paired outcomes or denominator; no interval can be calculated. |
| M04 | **[ ] BLOCKED** | No E/P task outcomes; B/D mechanism evidence cannot establish that notes suffice. |
| M05 | **[ ] BLOCKED** | No E/R task outcomes; graph contribution cannot be isolated. |
| M06 | **[ ] BLOCKED** | No R/L task outcomes; repair impact and unsafe omission cannot be compared. |
| M07 | **[ ] BLOCKED** | Host interaction evidence is local feasibility evidence only; the required on/off M contrasts and denominators are absent. |
| M08 | **[ ] BLOCKED** | No M trial usage/attempt dataset; failed-attempt inclusion and p95 cannot be reported. |
| M09 | **[ ] INCONCLUSIVE** | Benefit, efficiency, overlap, and interference rubric inputs are incomplete; the only defensible overall verdict is inconclusive. |

## Required evidence to resolve M

Complete the approved paired trials after the recorded gates are cleared. Preserve arm order, replicate rows, failures, usage counters, latency, safety outcomes, and exact denominators. Then score execution and planning tracks separately and report intervals rather than point claims.
