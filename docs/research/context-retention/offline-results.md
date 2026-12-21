# H1–H10 offline controls — 2026-12-21

From the repository root, with Node 22 and Git: `node bench/verify-offline.mjs`. The final stdout line is JSON; keep it separate from live ledgers. No model, credentials or OpenCode required. The observer tests use local test servers. The archive verifier replays existing measurements, not new inference.

## Reproduction and limits

Base `ed18839` plus research changes. Portable run: 212 tests passed across 54 files; 35 planned matrix cells and 16 distinct native control slots at one replicate. **Zero new model calls.** The full `npm test` run passed 256 tests and failed the same external tokenizer test as before (missing Windows vocabulary on Linux). The portable command explicitly excludes that file; no substitute token counts. Matrix v2 binds replicate count. Regenerate old plans and obtain separate approval before any live run.

## What the controls actually show

- H1: last-two reads lost the early ID and retained the late ID. This tests availability, not use.
- H2: both mirrored inputs preserve the same ordered facts under two presentations. No inference comparison yet.
- H3/H9: staged Git workspaces cover dependency change, unrelated edit and unknown ownership. Skipping checks passed 1/3. Rechecking everything passed 3/3 with three checks; the fixture-informed policy passed 3/3 with two checks. The policy knows the change category. This is not autonomous dependency detection or measured time saved.
- H4: the intended repair and two flawed implementations passed the public replay. Hidden checks rejected both flaws. These are predefined implementations, not generated patches.
- H5: 12 queue configurations (5 or 20 tasks, three modes, two rotations). Removing the first final result broke one task in independent modes and two in dependent mode. This tests the grader, not agent endurance.
- H6: the first event alone is identical across twins. Full traces and first deviations differ. Diagnosis grading is separate from patch execution.
- H7: jobs and attempts distinguish the twins; charge count does not. The direct adapter now supplies an observed value rather than asking the model to invent one.
- H8: the triggered policy stayed silent on the first failure and activated on the repeated failure. This tests timing only.
- H10: zero real pairs, so net recovery is undefined. No hypothesis receives a live verdict.

## Remaining gates

Offline integrity is not live approval. Transport-only records cannot close a campaign. `graderStatus` must come from independent grading (`PASS` or `FAIL`), not a model field. Ledger completeness does not certify the provenance of grades. The current matrix is a development plan, not every confirmatory contrast. A full live driver, actual host verification, paired trials, token and latency accounting, and held-out grading remain separate work. Do not use a generic task description as a substitute for a staged workspace. See [protocol](protocol.md) and [native baseline](native-baseline.md).
