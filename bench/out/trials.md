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

## Gate state (K01)

- K01 verdict today (2026-12-20): **blocked** — reason `missing-checkpoint-hash`. `bench/manifest.json` has `model.checkpointHash: null`; the manifest records the reason: the server `/v1/models` endpoint exposes no artifact digest and no local checkpoint file has been identified.
- Consequence: L02 (smoke cells), L04 (pilot), L05 (compaction factorial), and L10 (held-out) remain **BLOCKED** until a checkpoint digest is supplied to the manifest or the K01 gate is revised. No live trial is run against the model until then.
- L03 (pilot budget), L07 (H selection), L08 (held-out sample size), and L09 (frozen unseen tasks/arm order) may proceed from `docs/bench/protocol.md` only; every result produced by these cards is flagged as an **estimate** (no model access).
- No workaround was applied for the null checkpoint hash; the gate state is recorded as-is.

## Reviewer sign-off

- Reviewer: supervisor (this session's dispatcher).
- Final authority: the user.
- Sign-off: signed by dispatcher review on 2026-12-20 against hash table v1 (28 files, HEAD `c15a45b`). User acknowledgment: **PENDING**.
- Model access (L02 and beyond) is permitted only after sign-off is complete.