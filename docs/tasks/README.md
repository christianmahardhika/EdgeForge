# Execution queue — 210 cards

- [A Freeze environment](A-baseline.md) (13)
- [B Native differential](B-native-differential.md) (16)
- [C Repair foundation](C-foundation-repair.md) (21)
- [D Feasibility before graph](D-feasibility.md) (18)
- [E Session graph](E-graph.md) (11)
- [F Waypoint and bounded assembly](F-waypoint.md) (17)
- [G Lifecycle](G-lifecycle.md) (8)
- [H Navigation and recovery](H-navigation.md) (25)
- [I Shadow detection](I-boundaries.md) (6)
- [J Fixtures and oracles](J-fixtures.md) (20)
- [K Metrics and runner](K-metrics.md) (22)
- [L Trials — expand one run at a time](L-trials.md) (11)
- [M Decision](M-decision.md) (9)
- [N Release evidence](N-release.md) (7)
- [O Optional, blocked until evidence](O-extensions.md) (6)

## One card per dispatch

**Dispatcher:** Keep this document outside the model context. Pass only one row, its relevant contract paragraph, exact test target, last verified state and minimal file excerpts. Never paste all tasks into Qwen. Work in an isolated checkout. IDs run in order within a section unless noted. A–B before C; C before D; D gate before E–I. J–K may start after A, before C; L requires J/K and the relevant safe arms. M after L. N after decision; O optional. Never allow baseline drift: frozen N/L run from original fixtures and revision.

**Card grammar:** `ID | target | one change or observation ⇒ acceptance`. Repo-relative paths; proposed new files only when needed. Observation cards produce one redacted evidence row in the named report, not a code change. Each code row expands into five separately dispatched microsteps with suffixes `.red` (one test named ID), `.fail` (run it and confirm intended assertion fails), `.fix` (smallest single behavior), `.green` (rerun), `.review` (scope diff, full suite and evidence). Existing behavior already passes → record characterization, no gratuitous edit. No broken intermediate commit. For an intentional behavior change update the conflicting old assertion first and preserve positive coverage.

**Checks:** `node --test --test-name-pattern='<ID>' cmp.test.mjs` for index/CLI/package/storage; for `src/x.mjs` or `bench/x.mjs` use sibling `x.test.mjs` instead. Confirm matching test actually ran. `npm test` and `git diff --check` for checkpoint; `npm pack --dry-run` for changed exports. For runtime observations use only installed documented commands captured in A, not invented hook APIs. For fixture rows validate one JSON file with `node -e "JSON.parse(require('node:fs').readFileSync(process.argv[1],'utf8'))" <file>` plus stated oracle. Approval before expensive trials or commits. Target one behavior, one artifact per microstep, ~2–5 minutes excluding inference; split if >25 changed lines or a second concern. Long runs: launch one case/arm/seed, then separate collection. Stop after two failed fixes or missing public capability.

```text
Role: EdgeForge worker. Execute only <ID.suffix>.
Goal / non-negotiable constraint / active spec revision: <from dispatcher>
Allowed file: <one>. Prior evidence: <reference>. Acceptance: <row>.
No unrelated edits, grading changes, network or next task. Never infer success.
Return ID, PASS|FAIL|BLOCKED, file, actual command + result, evidence ref, next ID or blocker.
```

**Example C01.red:** in cmp.test.mjs reuse the existing compaction callback fixture; when event lacks result, after callback assert `assert.equal(Object.hasOwn(event,'result'),false)`. C01.fail must show true vs false, not a missing fixture. C01.fix removes only the static result assignment in index.mjs. C01.green checks native ownership; C01.review also checks checkpoint dedup and the full suite. This unit test alone does not prove native summaries work.


## Launch and stop rules


Start A01 only. If host absent, mark A03 BLOCKED; continue independent source checks A08–A13 where available, not runtime claims. J fixture drafting may proceed independently. Before B use an isolated observer with synthetic input only. Never run frozen unsafe L on user data. For J oracle tests use `node --test bench/oracles/S<n>.test.mjs`. For K first capture a validated command from actual host help; runner working contract (proposed, not installed): `node bench/run.mjs --case S2 --arm N --seed 1`. No unattended batch until a single row is manually reconciled with provider counts and grader output. For repeated trial cards append `.case.arm.seed` to ID and persist each result before continuing. A disabled or unsupported arm is not a zero score. Keep raw benchmark workspaces and private reviewer artifacts out of git.

Checkpoint per dispatch: `id | revision | status | observed vs expected | evidence | blocker | next`. Only dispatcher advances after review. Stop if unsure which path owns the next task. Do not ask the local model to implement an entire milestone from this document.
