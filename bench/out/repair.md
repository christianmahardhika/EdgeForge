# Repair verification notes (Section C)

Scope: unit-level proofs plus runtime replay for the v0.2.0 foundation repair. Baseline HEAD `5905977` (npm test 10/10); repaired HEAD `ba4d638` (npm test 131/131). Unit proofs run via `node --test cmp.test.mjs`; runtime replay runs via `bench/run-repair.mjs` (live host, B-2 serve+HTTP topology, LN-021). Per design R5, a bypass is reported with a reason and is never claimed as a successful CMP run.

## C20 — Repeat B manual summary on R

Claim under repair: the plugin must no longer replace OpenCode's native compaction summary, and its checkpoint must stay unique per note.

Unit-level proofs (green, `cmp.test.mjs`):

- **Native summary path runs.** `C01 compaction hook leaves a missing result unset so the native summary runs` — the compaction hook returns with `event.result` still `undefined`, so the host performs its own summary instead of the plugin recording one. OpenCode server plugin documentation (verified 2026-12-20): setting `event.result` records the compaction yourself and skips the model call; leaving it unset lets the native summary run. The old static `event.result = {summary: 'CMP checkpoint: ...'}` assignment was removed.
- **Supplied summary preserved.** `C02 compaction hook preserves a supplied result by identity and content` — a supplied `event.result` object survives the hook with identical identity (`===`) and content; the plugin never overwrites it.
- **Checkpoint unique per note.** `plugin persists compaction checkpoint in the active note` writes exactly one checkpoint; `plugin does not duplicate identical checkpoints` replays the compaction event twice and asserts the marker still appears once per note (dedup on the trimmed checkpoint text).

Runtime replay: **done** — `bench/run-repair.mjs` (live host; B-2 serve+HTTP topology: capture proxy + read-only probe `bench/probe.mjs`). Gates recorded: B10/B12 in `bench/out/native.md`; B16 equivalence gate passed (LN-021). Plugin under test: repaired HEAD `ba4d638` (index.mjs digest `2887847b296a46e3`). Three arms: Rdef (default options), Ralign (`{agents:['build']}`), Doff (`{agents:[]}`).

- **Run 1 (anomaly, recorded):** the host default session agent is `build`, not `orchestrator` (probe-observed `agent` field, both arms). The repaired plugin scopes both hooks via `allowed(event)` (design R2), so with default options (`agents ?? ['orchestrator']`) the hooks skip on a stock session: system=15421 chars (= B09 stock baseline), `[edgeforge]`=0, checkpoint=0 — while the unscoped probe still records the compaction event (`hasResult=[false]`). Frozen v0.2 hooks are unscoped (B-2 arm L fired +86 chars, B12; pre-filled result `hasResult=[true]`, B14). A runtime differential between frozen and repaired, not a harness bug (LN-022).
- **Run 2 (definitive):**
  - Rdef (default options): turn exit=0 wall=37303ms attempts=1; `/compact` status=200 wall=2027ms; probe compEvents=1 `hasResult=[false]`; agents observed `["build"]`; `[edgeforge]` in system=0 (hooks scoped out, R2); system=15427 chars; note present; checkpoint=0. Confirms the run-1 scoping observation.
  - Ralign (`{agents:['build']}`): turn1 exit=0 wall=43064ms; turn2 exit=0 wall=27611ms; `/compact` x2 status=200/200 (2045ms/2034ms); probe compEvents=2 `hasResult=[false,false]`; agents observed `["build","build"]`; note present; `## CMP Checkpoint` occurrences=1 across two compaction-hook firings (dedup); summary shape: no summary-like message found among 8 DB rows (matches B10 shape — the host summary path runs; the summary text is not persisted as a message row).
  - Wire attribution (disambig run, aligned arm, one turn + one manual compaction, timestamped pre/post capture): the turn request carries the transform guide and the context-hook active-session line (`[edgeforge]` occurrences=2: guide=1, activeLine=1; note facts EDGE-A-TITLE=1, EDGE-B-TITLE=1; system=14272 chars). The compaction summary request carries the guide only (`[edgeforge]`=1, activeLine=0; system=13901 chars) — the transform applies to the compaction path; the context hook does not fire there. Run 2's Ralign main capture (system=13915, `[edgeforge]`=1) matches the compaction-request shape: it is the largest history-bearing request in the window, not the turn request; the turn-request wire claim above comes from the disambig capture.
- **Verdict inputs (C20):** native summary retained — `hasResult=[false]` at every compaction hook firing (Ralign x2, Rdef x1), contrast frozen v0.2 pre-fill (B14 `hasResult=[true]`) and stock native (B10 `hasResult=[false]`). Checkpoint unique — exactly one `## CMP Checkpoint` across two firings. Scoping differential recorded under R2 (Rdef inert on agent mismatch: default-options plugin is inert on any host session whose agent is not `orchestrator`).
- **Verdict: done** (defOk and alignOk). Absolute system char counts vary across runs and plugin sets (13901–15427 observed); the differential signal is marker counts, checkpoint uniqueness, and `hasResult` at hook time — not absolute char counts.

## C21 — Disable repaired plugin and replay

Claim under repair: with the plugin disabled (or empty allowlist), host behavior is unchanged — no plugin markers, no session writes (design R2/R5).

Unit-level proofs (green, `cmp.test.mjs`):

- **Empty allowlist disables the guide.** `C04 empty agents allowlist leaves the agent system unchanged` — with `options.agents: []`, no `[edgeforge]` guide text is appended to the agent system.
- **Hooks skip disallowed agents.** `C05 context hook skips an agent outside the allowlist` — no text added to `event.system`; `C06 compaction hook skips an agent outside the allowlist` — note file unchanged, no checkpoint written.
- **Hooks skip missing identity.** `C07 hooks skip when the agent identity is missing` — an event without a string `agent` produces no injection and no note write; hooks require `typeof event.agent === 'string' && ids.includes(event.agent)`.
- **Storage guards reject redirection on both paths.** `C13 note read rejects redirected storage` (junction `.opencode` not followed) and `C14 checkpoint append rejects redirected storage` (outside sentinel unchanged), so a disabled or misconfigured plugin cannot leak writes through redirected stores.

Runtime replay: **done** — `bench/run-repair.mjs` run 2, Doff arm (`{agents:[]}`; run 1 Doff was consistent). Gates recorded: B10/B12; B16 equivalence gate passed.

- Doff (empty allowlist): turn exit=0 wall=12787ms attempts=1; agents observed `["build"]`; `/compact` status=200 wall=8ms; probe compEvents=1 `hasResult=[false]` (host compaction path runs with the plugin disabled); `[edgeforge]` in system=0; allowlisted plugin markers present=0; note files written=0; `## CMP Checkpoint` occurrences=0; system=15427 chars.
- **Verdict: done** — with the plugin disabled, host behavior is unchanged: zero plugin markers on the wire, zero session writes, native summary path intact (design R2/R5).

## Status summary

| Card | Level | State |
|---|---|---|
| C20 | unit | done (C01/C02 tests + checkpoint dedup tests) |
| C20 | runtime replay | done — run 2 (Rdef + Ralign): native summary retained, checkpoint unique; scoping differential recorded (LN-022) |
| C21 | unit | done (C04–C07, C13, C14 tests) |
| C21 | runtime replay | done — run 2 (Doff): zero markers, zero writes, host path intact |