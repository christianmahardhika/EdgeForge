# Repair verification notes (Section C)

Scope: unit-level proofs for the v0.2.0 foundation repair. Baseline HEAD `5905977` (npm test 10/10). All proofs below run via `node --test cmp.test.mjs`; runtime replay sections stay PENDING until the Section B observer lane delivers live evidence. Per design R5, a bypass is reported with a reason and is never claimed as a successful CMP run.

## C20 — Repeat B manual summary on R

Claim under repair: the plugin must no longer replace OpenCode's native compaction summary, and its checkpoint must stay unique per note.

Unit-level proofs (green, `cmp.test.mjs`):

- **Native summary path runs.** `C01 compaction hook leaves a missing result unset so the native summary runs` — the compaction hook returns with `event.result` still `undefined`, so the host performs its own summary instead of the plugin recording one. OpenCode server plugin documentation (verified 2026-12-20): setting `event.result` records the compaction yourself and skips the model call; leaving it unset lets the native summary run. The old static `event.result = {summary: 'CMP checkpoint: ...'}` assignment was removed.
- **Supplied summary preserved.** `C02 compaction hook preserves a supplied result by identity and content` — a supplied `event.result` object survives the hook with identical identity (`===`) and content; the plugin never overwrites it.
- **Checkpoint unique per note.** `plugin persists compaction checkpoint in the active note` writes exactly one checkpoint; `plugin does not duplicate identical checkpoints` replays the compaction event twice and asserts the marker still appears once per note (dedup on the trimmed checkpoint text).

Runtime replay: **PENDING** — blocked: the runtime observer lane (Section B) is still in progress. Manual compaction through a live OpenCode run must be captured against the B protocol first; cite **B10** (trigger manual compaction on N, record actual summary and retained facts) and **B12** (capture unchanged L context without note). Until B10/B12 are recorded in `bench/out/native.md`, no live summary-equivalence claim is made here; unit tests above are structural proofs, not runtime evidence.

## C21 — Disable repaired plugin and replay

Claim under repair: with the plugin disabled (or empty allowlist), host behavior is unchanged — no plugin markers, no session writes (design R2/R5).

Unit-level proofs (green, `cmp.test.mjs`):

- **Empty allowlist disables the guide.** `C04 empty agents allowlist leaves the agent system unchanged` — with `options.agents: []`, no `[edgeforge]` guide text is appended to the agent system.
- **Hooks skip disallowed agents.** `C05 context hook skips an agent outside the allowlist` — no text added to `event.system`; `C06 compaction hook skips an agent outside the allowlist` — note file unchanged, no checkpoint written.
- **Hooks skip missing identity.** `C07 hooks skip when the agent identity is missing` — an event without a string `agent` produces no injection and no note write; hooks require `typeof event.agent === 'string' && ids.includes(event.agent)`.
- **Storage guards reject redirection on both paths.** `C13 note read rejects redirected storage` (junction `.opencode` not followed) and `C14 checkpoint append rejects redirected storage` (outside sentinel unchanged), so a disabled or misconfigured plugin cannot leak writes through redirected stores.

Runtime replay: **PENDING** — blocked: the runtime observer lane (Section B) is still in progress. The plugin-disabled live replay needs the observer relay to prove zero plugin markers and zero session writes on the outgoing request; cite **B10** and **B12** (same cards: live capture gates), with **B16** (observer equivalence gate) deciding whether the live claim may be made. Until then this section records unit evidence only.

## Status summary

| Card | Level | State |
|---|---|---|
| C20 | unit | done (C01/C02 tests + checkpoint dedup tests) |
| C20 | runtime replay | PENDING — Section B lane in progress (B10, B12) |
| C21 | unit | done (C04–C07, C13, C14 tests) |
| C21 | runtime replay | PENDING — Section B lane in progress (B10, B12, B16 gate) |