# Learnings log

Durable learnings from executing the EdgeForge task queue ([docs/tasks/](tasks/README.md)).

Rules for this log:

- Append entries; never rewrite history.
- Each entry cites its card(s), date, evidence source, and impact.
- Separate **observed** (runtime/test evidence) from **documented** (source text) from **inferred**.

## LN-001 — Host version drift: v2.6.4 -> v2.6.5

- Cards: A03. Date: 2026-12-20.
- **Observed:** installed OpenCode is v2.6.5 (`@opencode/cli@2.6.5`, native binary served from an npx cache). Earlier plugin discovery was verified on v2.6.4.
- **Impact:** manifest pins 2.6.5; plugin load and hook behavior must be re-verified on this build before host trials. D01 remains the runtime feasibility gate.

## LN-002 — Context hook can mutate the outgoing assembly (documented)

- Cards: A04, feeds D01. Date: 2026-12-20.
- **Documented:** `session.hook("context", ...)` receives `system`, `messages`, `tools`, `options` as mutable fields; `sessionID`/`agent` are readonly. "Changes affect only the outgoing model call, not persisted history or configuration." Multiple plugins run in registration order.
- **Inferred:** selective message assembly (removing irrelevant path messages without touching persisted history) is architecturally supported by the V2 API surface.
- **Impact:** D01 must still prove it at runtime (marker visibility, tool-pair integrity, reload stability). Documentation alone is not verification.

## LN-003 — Compaction `result` suppresses the native summary (documented)

- Cards: A05, feeds C01. Date: 2026-12-20.
- **Documented:** in `session.hook("compaction", ...)`, setting `event.result` "records the compaction yourself and skips the model call"; OpenCode appends its summary prompt after hooks run. Result fields: `summary`, optional `native`, `metadata`, `tokens`.
- **Observed (source):** current `index.mjs` always sets a static checkpoint result, so the native model summary never runs.
- **Impact:** C01 fix direction confirmed: leave `result` unset when there is no EdgeForge checkpoint to contribute; preserve a supplied summary object untouched (C02).

## LN-004 — History read API and ordering (documented + gap)

- Card: A06. Date: 2026-12-20.
- **Documented:** plugin context is a server client; `ctx.session.context({ sessionID })` reads session messages; `ctx.session.list/get` exist; message metadata is read-only inside hook copies.
- **Gap:** ordering guarantees for `session.context` are not explicit in the docs; persisted-ID stability across a native return must be verified at runtime (B15).
- **Impact:** B15 digest baseline is the proof target for "history untouched" claims.

## LN-005 — No checkpoint hash or tokenizer on the inference server

- Cards: A08, A09. Date: 2026-12-20.
- **Observed:** `http://127.0.0.1:8080/v1/models` reports id `qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated`, owned_by `strata`, status `loaded`, context 131072 — no artifact digest, no tokenizer info.
- **Impact:** `checkpointHash: null` (reason recorded); quantization `iq3_xxs` is a model-id label claim only; **token-count claims are blocked** until a tokenizer is available — benchmarks run in diagnostic mode (F15), counting markers, usage counters, and wall time instead of exact tokens.

## LN-006 — Limit discrepancy between host config and server

- Card: A11. Date: 2026-12-20.
- **Observed:** host config model limit output 16384 vs server max output 131064; context agrees at 131072. Compaction `auto: true`, `buffer: 16384`.
- **Impact:** effective output cap follows the lower host value; budget math (F11) must use host-configured limits, not server maxima.

## LN-007 — Installed public types are absent (native binary)

- Cards: A04, A05, A06. Date: 2026-12-20.
- **Observed:** the npx cache contains only the native CLI binary and platform packages — no bundled `.d.ts`, no local `@opencode/plugin` SDK.
- **Impact:** type inspection relies on published docs plus runtime probing; the manifest records "absent" with evidence. Future cards must not assume a local SDK.

## LN-008 — Global host baseline affects all arms

- Cards: A07, A10. Date: 2026-12-20.
- **Observed:** global config loads two plugins (agents-opencode guards, omniroute-v2 provider) and two MCP servers (gitlab-ee), and pins the model to `...#low` with `reasoningEffort: low`, `reasoning_budget_tokens: 2048`. Temperature/topP/seed are not pinned.
- **Impact:** arm N ("stock") is defined against this global baseline; every trial records config hashes. Sampling parity across arms requires the pinned `#low` variant; any host-default sampling must be logged, not assumed.

## LN-009 — Process deviation: work on main, not an isolated checkout

- Cards: all (dispatch rules). Date: 2026-12-20.
- **Decision:** execute directly on `main` with per-section commits instead of isolated worktrees, because this session is the sole executor/supervisor and subagent lanes are sequential and file-scoped.
- **Impact:** each section commit is the verification boundary; `npm test` must be green at every commit. If parallel lanes are introduced later, switch to worktrees.

## LN-010 — Inference endpoint verified live

- Cards: A08, A10 (support); unblocks live portions of B and L. Date: 2026-12-20.
- **Observed:** `http://127.0.0.1:8080/v1/chat/completions` answered a minimal prompt: `finish_reason: stop`, usage `in=29 out=24`, `reasoning_content` present.
- **Impact:** live trials are executable; OpenAI-compatible usage counters exist (B04 can read real usage); the model emits reasoning content even at minimal settings — compaction and summary flows must account for reasoning tokens.

## LN-011 — Section A and B-unit commits pushed; pushed state independently verified

- Cards: A01–A13, B01–B08 (commit boundary). Date: 2026-12-20.
- **Observed:** commits `cefcd28` (Section A freeze artifacts) and `1d18d3a` (observer + unit tests) pushed to origin/main. HEAD-state verification via isolated clone of the pushed commit: 19/19 tests pass (~1.5s).
- **Impact:** committed state is green independent of the in-progress C lane (working tree edits to cmp.test.mjs) and B-2 runtime lane. Lanes continue on top; each section commit remains the verification boundary.

## LN-012 — Foundation repair landed; compaction result ownership is the key fix

- Cards: C01–C19 (C20/C21 unit-proven, runtime replay pending B10/B12/B16). Date: 2026-12-20.
- **Observed:** static `event.result` assignment removed from the compaction hook (native summary now runs; supplied result preserved by identity); hooks gated on `typeof event.agent === 'string' && ids.includes(event.agent)`; shared `storage.mjs` guards (`validId`/`dir`/`file`) now serve both CLI and plugin; guide text switched to `opencode-edgeforge` with `opencode-cmp` kept as alias bin; SPEC.md corrected to "Context Memory Path" with citation, no performance attribution. `npm test` 10/10 → 33/33 (cmp 24 + bench 9). `npm pack` now ships 6 files including `storage.mjs`.
- **Deviation noted:** cli.mjs usage message still prints `opencode-cmp` (C11 mandated zero behavior change; alias bin keeps it truthful). SPEC documents `opencode-edgeforge` as primary.
- **Impact:** R2 scoping (empty allowlist = hooks off) and R5 bypass-with-reason are now unit-proven. D lane may build `src/project.mjs` projection on top; C20/C21 close when B-2 delivers runtime replay.

## LN-013 — Three parallel lanes with disjoint file scopes

- Cards: process record (B-2, D-unit, J). Date: 2026-12-20.
- **Observed:** after the C commit (`1027a79`), three lanes run concurrently with non-overlapping ownership: B-2 runtime differential (bench/run-native.mjs, bench/probe.mjs, bench/out/native.md — frozen L arm re-pinned to `git show 5905977` after HEAD moved); D-unit D03–D12 (src/project.mjs, src/project.test.mjs, index.mjs, cmp.test.mjs — C gate satisfied); J fixtures/oracles J01–J20 (bench/cases/, bench/oracles/ — queue permits J after A, independent of C–I).
- **Impact:** each lane is verified separately on completion; commits stay per-section. K (metrics/runner) waits for J's case schema; D-runtime (D01/D02/D13–D18) waits for B-2's harness results.

## LN-014 — J fixtures and D-unit projection landed; case schema frozen for K

- Cards: J01–J20 (done), D03–D12 (done); D01/D02/D13–D18 remain runtime-pending. Date: 2026-12-20.
- **Observed:** `npm test` 33 → 90 (cmp 28 incl. 4 D12 tests, bench 9, oracles 38, project 15), ~2.1s, verified independently. Case schema frozen: `{schema:1, scenarioId, title, protocolRef, summary, setup, turns[{id,role,text}], facts{mustRetain,mustExpose,mustExclude,nextAction}, expectedObservations}` — no grader verdict or expected raw output embedded; every required marker is introduced by a scripted turn (test-asserted). Projection API frozen: `projectRequest(request, binding) → {request, bypass}`; pure, zero mutation (structuredClone-verified); bypass reasons enumerated (`unmapped-id:`, `incomplete-group:`, `unknown-envelope:`, `mixed-summary`, etc.). D12: plugin option `projection: {binding}`, default OFF = byte-identical behavior; bypass leaves event untouched and logs reason only (R5).
- **Risk noted:** the projection's message-field allowlist (`role/content/id/name/tool_calls/tool_call_id/metadata/refusal`) is strict; real host context-hook messages may carry extra fields and would bypass with `unknown-envelope:<index>`. That is correct R5 behavior, but D13–D18 runtime inspection must check which fields the real host sends before claiming selective mode is viable.
- **Impact:** the K lane can build runner/scorer against the frozen case schema. C20/C21 still await B-2's runtime replay.

## LN-016 — L01 freeze landed; grading surface frozen at hash table v1

- Cards: L01 (done). L02–L11 remain gated. Date: 2026-12-20.
- **Observed:** `bench/out/trials.md` freezes 28 files (10 cases, 10 oracles, score.mjs, run.mjs, observe.mjs, manifest.json, index/cli/storage/package.json) at HEAD `c15a45b`, baseline `5905977`. Four spot-check hashes re-computed independently — all match. Re-freeze table is append-only (empty at v1). K01 gate recorded as blocked (`missing-checkpoint-hash`): L02/L04/L05/L10 BLOCKED until a checkpoint digest exists; L03/L07/L08/L09 may proceed as protocol-only estimates. Reviewer sign-off: dispatcher-signed, user acknowledgment PENDING — model access only after sign-off.
- **Impact:** any later edit to a frozen file requires a re-freeze entry; the B-runtime lane's live run (B09–B16) does not touch the frozen surface, so no re-freeze is expected from it.

## LN-017 — L estimation cards landed; held-out power is currently unreachable under the frozen list

- Cards: L03, L08, L09 (done as estimates/freezes, no model access). L02/L04/L05/L06/L07/L10/L11 remain gated on K01 + pilot data. Date: 2026-12-20.
- **Observed:** `bench/out/trials.md` appended (append-only; prior sections byte-identical, verified via git diff — only a trailing newline added). L03: 180 planned runs, 576 turn instances, 48–96 wall-hours (5–10 min/turn, provisional from B-2 boot-stall facts), 144 h timeout ceiling, 120 h provisional approval cap; token cap deferred (LN-005, no tokenizer) and expressed as wall-time + K15 usage-counter policy. L08: paired McNemar-consistent sizing under ASSUMED discordant rate 20% (p10=0.15/p01=0.05), delta 0.10 → n=150/track unadjusted, **181/track with Bonferroni** (pre-registered); compute cap 120 h. L09: analysis seed **20261220**, holdout HP1–HP3 (planning) + HE1–HE3 (execution), arm order = `generateOrder(blockSeed, ARMS)` with `blockSeed = seed + taskIndex×100 + replicateIndex`; 4 orders spot-check-recomputed against the frozen table — all match.
- **Key finding:** the frozen holdout list has only 3 tasks per track, far below the pre-registered 181/track — held-out power is UNREACHABLE under the current list. Either expand the holdout after pilot discordant-pair rates are measured, or label held-out results exploratory (protocol line 48). This is recorded so no one later treats the 3-task list as adequately powered.
- **Impact:** L03/L08/L09 are honest pre-registrations pending a checkpoint digest; every figure is flagged estimate/assumption. The 3-vs-181 gap is the binding constraint for any later GO decision on held-out evidence.

## LN-018 — Checkpoint digest and tokenizer both exist on disk; LN-005 is partially refuted

- Cards: environment probe (supervisor), no code change. Date: 2026-12-20.
- **Observed (bounded probe of the Strata serving config and artifact directory):** the inference server at 127.0.0.1:8080 is a Strata python engine serving model `qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated` from `D:\...\Strata-data\models\qwen4-35b-a3b`. Two facts unblock frozen assumptions:
  - (a) **A genuine artifact digest exists.** `trunk40-GSQ-RCO-IQ3_XXS-abliterated.gguf.prepared.json` records `{"tool":"qwen4_split_gguf","version":1,"at":"2026-12-15T20:46:58","source":{"size":15537914144,"digest":"c3109cebb049bed371874ba69e825f627ff6e830377875a6f02e3e143dba2900"}}`. The 64-hex SHA-256 is the digest of the source GGUF (size matches `Qwen4-35B-A3B-GSQ-RCO-IQ3_XXS-abliterated-00001-of-00002.gguf`); `trunk40` (15,051,128,128 B) is the split-derived native artifact. K01's `missing-checkpoint-hash` block can therefore be cleared with a real, provenance-backed digest — no 14GB re-hash required (a full re-hash of the source remains available as optional verification).
  - (b) **A complete tokenizer exists.** The launch config's `tokenizer` path holds `vocab.json` (5,737,005 B), `merges.txt` (3,600,844 B), `chat_template.jinja` (11,670 B), plus `tokenizer.json` (gpt2/qwen4 pre-tokenizer, vocab_size 248320, n_merges 247587, eos 248046, QWEN35 pre_pattern from llama.cpp). This refutes LN-005's "tokenizer absent": a zero-dependency BPE counter is buildable in pure JS, so the benchmark can move beyond diagnostic-only mode and make token-count claims (F15 constraint lifted).
- **Caveat:** the served model is a composite (trunk40 native + Q6_K_XL PLE + expert-profile-40x256.bin); the recorded digest identifies the source model, not the composite. Using it as `checkpointHash` detects upstream substitution but should be recorded with provenance (tool, source size, timestamp) and, ideally, supplemented by a digest of the small expert-profile artifact.
- **Decision pending (user):** whether to (1) supply the digest to `bench/manifest.json` (a re-freeze entry, since the manifest is in the frozen surface) to clear K01 and unblock L02+, and (2) build a pure-JS tokenizer module to lift diagnostic-only mode. Neither applied yet.

## LN-015 — Runner and scorer landed; live trials blocked by design until a checkpoint digest exists

- Cards: K01–K22 (all done). Date: 2026-12-20.
- **Observed:** `npm test` 90 → 115 (run 11 + score 14 new), verified independently. Runner CLI contract implemented (`node bench/run.mjs --case S2 --arm N --seed 1`); with the real manifest it prints `blocked: missing-checkpoint-hash` and exits 2 — intentional, because `model.checkpointHash` is null (LN-005). Arms frozen `N,T,P,L,R,E`; default block = 10 cases × 6 arms. Scorer: p95 nearest-rank, seeded paired-cluster bootstrap (reproducible), interaction exactly zero for additive fixtures, integrity veto blocks regardless of savings, missing measurements stay null+reason.
- **Impact:** the L-trials lane is unlocked mechanically (J + K done) but every live trial stays blocked until a model checkpoint digest is supplied or the gate is explicitly revised. N/L runtime differential (B-2) and the D gate remain the critical path.

## LN-019 — K01 re-freeze unblocks live trials; the blocked gate had masked an unwired live host

- Cards: K01 re-freeze + live host wiring (supervisor). Date: 2026-12-20.
- **Observed:** after supplying `model.checkpointHash` (source-GGUF digest from `prepared.json`, user-approved) and the tokenizer record to the frozen manifest, the K01 gate flipped blocked -> unblocked and the CLI immediately failed with `createLiveHost is not defined` — the reference in `bench/run.mjs` main had never executed because every live run was blocked. A gate that blocks everything masks unwired code downstream; unblocking is what exercises it.
- **Fix:** implemented `createLiveHost` (one session id per run; shell-spawn of the `opencode.cmd` npx shim — the standalone `opencode.exe` is blocked by the local application-control policy — returning turnId/status/wallMs/usage only, R4) and `quoteWinArg` (MSVCRT quoting: n backslashes before an embedded quote become 2n+1; a trailing run becomes 2n). Tests: K01 real-manifest now asserts unblocked; the CLI blocked-path test injects a synthetic manifest via `--manifest` (no host launch). `npm test` 116/116.
- **Case-text finding:** `bench/cases/S10.json` turn-2 contains an embedded double quote (`"that one"`). `bench/run-native.mjs`'s `q` helper throws on any argument containing `"` — the B-2 harness will fail on S10 turn-2 unless extended to the 2n+1 rule. Flag at B-2 report review.
- **Impact:** live trials L02+ are runnable through the CLI (gate unblocked; provenance-backed digest; caveat: the digest pins the source model, not the served composite). Re-freeze recorded in `bench/out/trials.md` (entry appended; hash table v1 untouched): manifest.json `ae9c521f...ce549` (7530 B), run.mjs `30c77a6d...7c5ad` (23356 B). Tokenizer build (user-approved) is the next lane.

## LN-020 — Pure-JS BPE tokenizer lands; `ignore_merges:true` does not predict the serving path

- Cards: tokenizer lane (built by subagent, finished and verified by supervisor). Date: 2026-12-20.
- **Built:** `bench/tokenizer.mjs` — pure-JS, zero-runtime-deps byte-level BPE token counter that loads the frozen artifact (`vocab.json` + `merges.txt` + `tokenizer.json`) via `bench/manifest.json` `model.tokenizer.path`. Two counting modes: default `ignore_merges` (pre-tokenize → byte-map → exact vocab lookup, per-byte fallback on miss) and `useMerges:true` (full byte-level BPE with lowest-rank pair merges). Plus a faithful `chat_template.jinja` port: `renderPromptParts` (role-bracketed system/user/assistant/tool blocks, `<think>`/`</think>` handling, `preserve_thinking` strip-before-last-user, tool-result reordering, effort resolution `off|xhigh|high|low`), `countPromptMessages` (structural specials as single ids resolved via vocab lookup, text segments encoded in the requested mode), and a CLI guard (`--text`/`--file`/`--use-merges`). `add_bos=false`, so raw text adds no BOS.
- **`ignore_merges` finding (refutes a naive read of the metadata):** `tokenizer.json` declares `ignore_merges:true`, but the live serving runtime applies BPE merges. Verified empirically: `countPromptMessages(messages,{useMerges:true}).count` equals the server's `usage.prompt_tokens` (hello=23, "hai dunia"=24 against `http://127.0.0.1:8080/v1/chat/completions`). The two modes diverge sharply (e.g. `tokenizerization`: ignore=16 ids vs bpe=2 ids), so the mode choice materially changes counts. The module defaults to the metadata-declared mode and exposes `useMerges` explicitly (R5: reported, not silently picked); for server-accurate benchmark counting `useMerges:true` is the correct mode.
- **Cross-check (two independent confirmations):**
  1. Pure-Python re-implementation (byte map + QWEN35 ASCII-equivalent pre-tokenization + BPE merge loop + vocab lookup, written independently of the JS module): every emitted id matches on all 7 samples in both modes, including the S1 turn-1 text (ignore=54, bpe=37 — equal to the pinned T07 golden). The `tokenizers` 1.0.0 library is present but its pipeline cannot express split → per-piece byte-map → BPE (the model receives unmapped pieces and the byte-mapped vocab breaks raw-text lookup), and `transformers` is absent; the BPE loop was ported directly instead.
  2. Live server: `usage.prompt_tokens` equals local `countPromptMessages` for both probes above.
- **Byte map:** GPT-2-style but derived empirically against `vocab.json`: identity for bytes 33–126 and 161–255 (except 173); the remaining 68 bytes {0–32, 127–160, 173} map to `chr(256+n)` in ascending byte order (space, byte 32, maps to `chr(288)` → id 220).
- **Tests:** 15 new (T01–T15: loader validation, determinism across loads, monotonic scaling, empty/whitespace, id range + inverse-vocab membership, decode round-trip, S1 golden, chat-template golden hello=23, server-validated probes A–E, unsupported-input throws, tool reordering, ~50KB under 2s, CLI guard). `npm test` 116 → 131, all green.
- **Caveats:** counts are for the source tokenizer artifact, not the served composite (trunk40 native + Q6_K_XL PLE + expert-profile-40x256.bin); the recorded digest pins the source model only. Pre-tokenization was cross-checked with an ASCII-equivalent pattern (samples are ASCII-only); the JS module uses the full Unicode `gu` pattern from `tokenizer.json`.
- **Impact:** exact token counting is now available, partially refuting LN-005 ("tokenizer absent"). Benchmark token accounting can use `useMerges:true` for server-accurate counts; L03/L08 pilot-budget and held-out power estimates can now use real token numbers instead of estimates.

## LN-021 — Native differential runtime lane: frozen-plugin load bug found live; serve+HTTP topology replaces `run --standalone`

- Cards: B09–B16 (docs/tasks/B-native-differential.md). Date: 2026-12-20. Lane: B-runtime subagent; supervisor verified deliverables.
- **Root cause found live:** the first full run's L arm was effectively a second stock arm — `extractFrozen` computed digests via `git show` but never wrote `index.mjs`/`cli.mjs`/`package.json` to the temp dir, so the `file://` plugin entry pointed at an empty directory and the host silently loaded nothing (no error, no log line). Fix: persist the three files; load evidence is then observable two ways — the host log `loading plugin` line (attributable via the mkdtemp base name, with bounded retry because log flush can lag serve readiness) and probe hook events. Post-fix: B12 `frozenLoaded=true` (+86 chars vs stock N), B13 6/6 synthetic facts duplicated on the wire, B14 frozen plugin pre-fills `event.result` (`hasResult=[true]`) vs stock host-generated (`hasResult=[false]`, B10), note gains `## CMP Checkpoint` only in L.
- **Topology deviation (recorded):** `opencode run --standalone` stalls on this host after "cli starting" — the serve child reaches LISTENING (~1s–60s) but the parent never connects (netstat inspect2/3); exp1–exp5 ruled out config delta, autoupdate/models-fetch knobs, mcp, and DB state. Turns are driven through the v2 HTTP API (POST /api/session, /prompt, /compact) against one long-lived `serve --hostname 127.0.0.1 --port <p>` per project (fresh DB, Basic auth, 120s timeout, retry once). Manual compaction via the real `/compact` endpoint works (200/12ms) but `time_compacting` is unreliable; probe compaction-hook events are the reliable co-signal.
- **Gate:** B16 runtime equivalence passed (cap1=observer=cap2=9, digest multisets + normalized envelopes equal, direct replay 200) → live claims unblocked. `node --test bench/observe.test.mjs` 9/9; `npm test` 131/131.
- **Provenance:** frozen v0.2 extracted at commit 5905977 (not HEAD); digests index=3da3bcb6…, cli=deffada8…, package=9db0cd1d…. Evidence in `bench/out/native.md` (markers/ids/counts/digests only, no raw prompt bodies).
- **Impact:** the serve+HTTP harness (`bench/run-native.mjs` + `bench/probe.mjs`) is reusable for the C20/C21 runtime replays and the D-runtime lane (D01/D02/D13–D18). The empty-plugin-dir failure mode is a standing lesson: a `file://` plugin entry that resolves to a missing/empty package fails silently — always confirm load via host log or probe events, never assume wiring.

## LN-022 — Host default agent is `build`: default options leave the repaired plugin inert; alignment proves the write path (C20/C21 runtime)

- Cards: C20/C21 (docs/tasks/C-foundation-repair.md). Date: 2026-12-20. Supervisor lane; harness `bench/run-repair.mjs` + `bench/probe.mjs` (now records `agent` on compaction events).
- **Observation:** the host default session agent is `build`, not `orchestrator` (probe-observed `agent` field; `session_v2.agent` is null when unset). The repaired plugin scopes context + compaction hooks via `allowed(event)` (design R2): default options (`agents ?? ['orchestrator']`) skip both hooks on a stock session — stock wire (system 15421–15427 chars, `[edgeforge]`=0, checkpoint=0) while the unscoped probe still records `hasResult=[false]`. Frozen v0.2 hooks are unscoped (arm L fired +86 chars, B12; pre-filled result `hasResult=[true]`, B14) — a runtime differential between frozen and repaired, recorded honestly.
- **Alignment proves the repair:** Ralign `{agents:['build']}`, two turns with `/compact` between them: `hasResult=[false,false]` (native summary path runs), exactly one `## CMP Checkpoint` across two hook firings (dedup), note present. Disambiguation run (timestamped pre/post-compaction capture, aligned arm): the turn request carries guide=1 + active-session line=1 + note facts (system=14272 chars); the compaction summary request carries the guide only (activeLine=0, system=13901) — the transform applies to the compaction path, the context hook does not fire there.
- **Harness lessons:** (1) `runTurn` must count existing assistant rows (baseline) before prompting so a resumed turn waits for the new row; (2) `time_compacting` is unreliable (LN-021) — probe compaction events are the co-signal; (3) `/compact` on a quiet session can no-op (200 without a hook event within 90s) — interleave turns; (4) the largest history-bearing capture in a window can be the compaction request, not the turn request — marker attribution needs timestamped pre/post capture, not max-bytes alone.
- **Gate:** C20 done (defOk+alignOk), C21 done (Doff: zero markers, zero writes, host path intact). `npm test` 131/131. Evidence: `bench/out/repair.md` runtime sections; digest index.mjs=`2887847b296a46e3`.
- **Impact:** runtime arms must align `options.agents` to the observed host agent — a default-options arm proves scoping-out behavior, not the write path. The disambiguation capture pattern is reusable for the D-runtime lane (D13–D18).

## LN-023 — D-runtime feasibility lane: array-content host contract fixed live; prompt-ids honoured; gate artifacts explained — decision notes-only

- Cards: D01, D02, D13–D18 (docs/tasks/D-feasibility.md). Date: 2026-12-20. Harness `bench/run-hooks.mjs` (new) + additive envelope recording in `bench/probe.mjs` (per-message `Object.keys` + content kind, added to diagnose the run-2 crash). Evidence: `bench/out/hooks.md`; run 3 of record, HEAD `6fc7483`, exit 0, ~4m17s.
- **Host transform contract (the lane's only plugin-source fix, commit `6fc7483`):** the host maps over each message's content when sending a prompt (`content.map(...)`), so plugin-injected notes with **string** content crashed every projected request at send time. Run 2: T4–T8 all exit=124 at the 120s deadline, zero post-restart probe events, D02 postProbeIds=0. After the fix (notes inserted as `[{type:'text', text: ...}]` at both insertion sites in `src/project.mjs`; `project.test.mjs` predicates updated with a `noteText` helper): run 3 T4–T8 all succeed (11.5–63.6s). Rule: any content the plugin injects into host conversation messages must be array-of-parts; string content crashes the send path.
- **Prompt-ids honoured:** every pre-assigned prompt id (`msg_000000000001` + 14-digit pad; T1 = `msg_00000000000100000000000001`) appears verbatim as the DB user-row id for T1–T8, including across restart (T4) and after compaction (T7); a turn without a pre-assigned id (T-x) gets a host-generated id. Ids are a reliable join key for DB↔wire forensics.
- **Envelope shapes (probe-observed):** host conversation messages carry exactly `["id","role","content"]`; the injected system note carries `["role","content"]` (no id); tool messages at hook time carry `["role","content"]` — no `tool_call_id` — while the final wire body carries it (host normalises after the context hook; inference, both observations recorded). Consequence: the envelope validator rejects tool messages without `tool_call_id` (`unknown-envelope:<index>` — T5-second/T6/T7/T8 requests bypassed) and ids absent from the binding (`unmapped-id:<id>` — the T-x request). Projection fired only on T4 and T5-first-call; group integrity is still proven at the wire (4 calls / 4 results, orphans=0 unclosed=0 duplicates=0 allOrdered=true).
- **Gate artifacts (forensics; statuses not re-graded per R5):** D02's post-restart id check reads only projected context events, so path-B ids legitimately absent from the projected wire read as instability (missingProbe=2 = exactly T1's path-B exchange, `msg_00000000000100000000000001` + `msg_2935871db001sgVPHWiodEhE1V`; missingDb=0 proves true stability; union across all post-restart events = missing 0). D14's parity gate compares row-type totals and broke on arm C's cold-start first-turn loss (turn 100 zero rows — `makeProjectReal` does not pre-start serve, and the harness discards the `runTurn` rec so the cause is unrecorded) while every drift signal stayed clean; run 2's parity=false had the mirror cause (arm P's T4 timed out pre-fix). D13's skip reason is static text naming D01/D02 although only D02's status blocked the gate. Same class of error as the B-lane silent-plugin-dir lesson: confirm what a gate actually observes before trusting its verdict.
- **Compaction interruption artifact:** restarting serve immediately after the compaction co-signal kills the native summary mid-flight (row `msg_2935a5896001ROLsf9wkno2m7u`: `status:"failed"`, `error:{type:"compaction.interrupted"}`, no summary text; created 12:08:21.405Z, updated 12:08:25.575Z) — same artifact in runs 2 and 3. `summaryPresent=false` is the honest observation; summary-mode filtering is neither proven nor disproven. D16 stays done with its recorded reasons.
- **Runs:** run 1 blocked at D01 (`serve not ready within 60s` — cold serve exceeded the readiness deadline, within the LN-021 1–60s range); run 2 exposed the string-content crash; run 3 (HEAD `6fc7483`) is the evidence of record. Decision: **notes-only** — blocking gates d02/d13/d14 (the code's blocking list is d01/d02/d13/d14/d17; the D18 comment additionally names d15/d16 as GO requirements but the code omits them from the filter — recorded as-is). A GO re-grade would require harness changes (union of post-restart ids across all events; capture the D14 `runTurn` rec; D13 gate wording) plus a completed native summary — out of scope for this lane.
- **Impact:** the array-content rule is a standing contract for any future plugin-side message injection (F/G lanes). The gate-artifact findings mean the lane's runtime evidence is stronger than its recorded statuses; the publish stays notes-only until the harness is corrected and re-run (R5).

## LN-024 — D re-grade lane: envelope relaxation for hook-time tools; gate artifacts cleared; D16 summaryPresent false negative fixed — decision GO

- Cards: D01–D18 re-grade (docs/tasks/D-feasibility.md). Date: 2026-12-20. Supervisor lane; harness gate fixes in `bench/run-hooks.mjs`, envelope relaxation in `src/project.mjs`, D16 `summaryPresent` fix. Commits: `e6c5cb3` (boundary 1 — harness gate fixes + envelope relaxation + 5 unit tests; `npm test` 136/136) and `888217f` (`summaryPresent` fix). Runs 4 (HEAD `e6c5cb3`) and 5 (HEAD `888217f`); run 5 is the evidence of record. Evidence: `bench/out/hooks.md`.
- **Envelope relaxation (`src/project.mjs`, `e6c5cb3`):** hook-time tool continuations (`role:'tool'` without `tool_call_id`) are accepted as pass-through — exempt from the strict envelope check and id mapping, never paired by inference, inheriting the fate of the nearest preceding assistant positionally (bypass `unpaired-tool:<index>` if none), and a trailing unpaired tool is accepted as `current`. All other envelope checks unchanged. Verified live in run 5: the T6 request is `projected=true` **with** the two id-less tool messages retained (probe event [6]); D15 `bypassLineCount=1` (only the T5-second native-view request). The run-3 `unknown-envelope` bypass class (T5-second/T6/T7/T8) is gone. `src/project.mjs` digest changes to `652b61f4263f762b`; the other four plugin files unchanged from run 3.
- **Gate-artifact fixes (all in `e6c5cb3`):** D02 defers its verdict to a final-evaluation phase that unions ids across **all** post-restart context events (run 5: interim `missingFromProbe=2` → final 0/0 across 7 events, `postProbeIds=15 postDbIds=26`); D13 gates on D02's final status with a dynamic skip reason and a bounded T4 window `[windowStart,windowEnd]` (run 5: projection applied, A present, B detail absent, `bTitleNonSystem=0`); D14 records the serve outcome and every turn rec and ensures arm-C readiness before the turn loop (run 5: all 4 turns succeed, `parity=true`, `compositionP=compositionC`).
- **D16 `summaryPresent` false negative (`888217f`):** run 4's check compared the **raw** summary prefix against the `JSON.stringify`-ed wire text (newlines/quotes escaped) and the wire serialization omits message ids, so both branches failed even though the summary was on the wire (the probe context event carried it; the post-compaction capture had 3 messages; B-detail markers present). Fix: match the JSON-escaped prefix (`JSON.stringify(prefix).slice(1,-1)`) plus an escaping-safe fragment fallback (`summaryText.split(/[\n\r"\\]/)` trimmed, len≥20), verified against both string and array wire-content shapes. Run 5: native summary completes (1367 chars, `wallMs=10046`), `summaryPresent=true`.
- **Decision: GO** (run 5). All seven gates true (`d01`–`d17`), `blocking=[]`; the D18 blocking filter now includes d15/d16. Supersedes the run-3 notes-only. Caveats published with the GO: D16 `bDetailContamination=3` — the native summary resurrects B detail, so projection-side filtering is **not proven for summary mode**; D17 `unmappedIdBypassLines=9` (session X's tool loop, recorded not gated; `zeroCrossSession=true`); D02 `preProbeIds` varies between runs (5 in run 4, 4 in run 5) — a sampling race when pre-restart ids are read; the final union still covers every id in both runs.
- **Runs:** run 4 (HEAD `e6c5cb3`) passed all seven gates but `summaryPresent=false` (artifact — fixed by `888217f`); run 5 (HEAD `888217f`) is the evidence of record with `summaryPresent=true`. `npm test` 136/136.
- **Impact:** standing contracts — (1) a gate must observe what it claims to observe (union across all post-restart events, not the first); (2) wire-text comparisons must account for JSON escaping and id-stripping in the host serialization; (3) serve readiness needs a bounded retry with a recorded outcome; (4) summary-mode claims are limited to projection-side filtering because the native summary carries B detail through. The D lane is fully green: all cards done, decision GO.

## LN-025 — E lane landed: graph metadata validation and versioned snapshot I/O (unit-proven)

- Cards: E01–E11 (docs/tasks/E-graph.md). Date: 2026-12-20. Commits: `5f3053e` (E01–E08, src/graph.mjs + 22 tests) and `4ac1888` (E09–E11, src/snapshot.mjs + 8 tests). `npm test` 136 → 166, all green. Both modules are standalone: index.mjs, storage.mjs, package.json and cmp.test.mjs untouched.
- **API surface (frozen shape for F/G lanes):** `src/graph.mjs` — `parseMetadata(text) → {meta, bypass}` (extracts the first ```json fenced block; rejects `no-metadata-block`/`bad-json`/`not-object`/`unknown-schema:<v>`/`bad-*` shapes); `validateGraph(meta) → null | reason` (E02 `duplicate-path:`, E03 `missing-parent:<child>:<parent>`, E04 `parent-cycle:`, E05 `missing-dependency:`/`dependency-cycle:`, E06 `no-full-path`/`multiple-full-paths:<n>`/`unknown-active:`/`bad-active:`, E07 `ambiguous-message:<id>`, unknown state `unknown-state:<id>`); `renderMap(meta) → string` (throws `unknown-state:<id>` if called on unvalidated metadata). `src/snapshot.mjs` — `graphDirectory(directory, sessionId) → {directory, bypass}`; `writeRevision(graphDir, rev, text) → {ok, reason}`; `replaceCurrent(graphDir, rev) → {ok, reason}`; `readCurrent(graphDir, sessionId) → {meta, text, bypass}`; `importFlatNote(graphDir, sourcePath, sessionId) → {ok, reason}`.
- **Design decisions the design doc left open (recorded):**
  1. Canonical map order = the `paths` array order in the metadata, never re-sorted (matches the src/project.mjs binding order).
  2. Unknown path state: `validateGraph` REJECTS with `unknown-state:<id>` (R5) — it can neither be silently dropped nor counted toward the single-full-path rule.
  3. E07: the same message id twice inside ONE path is the same owner (allowed); only cross-path claims conflict (`ambiguous-message:`). The card text says "Bind native message" while the dispatch text says "message IDs" — the dispatch interpretation (ids) was implemented.
  4. Map line format follows the src/project.mjs precedent: full → `id title [active]`; preserved → `id title [preserved waypoint:<waypoint>]`; archived → `id title [archived]` ("title only" = title + state marker, no waypoint/message detail); evicted → absent line.
  5. Directory suffix: the existing convention is computed inline in index.mjs/cli.mjs (`sha256(id).digest('hex').slice(0,16)`); storage.mjs exports no suffix helper and could not be modified by this lane, so snapshot.mjs reuses the same one-liner. A shared helper is a candidate for a later card.
  6. E09 overwrite semantics: an existing `rev-<n>.md` is REJECTED (`revision-exists:<n>`), never overwritten; writes use `openSync('wx')` + fsync-before-close. `replaceCurrent` stages `CURRENT-<rev>.stage` on the same filesystem (fsync) then renames over CURRENT; orphan stages are overwritten, CURRENT is never auto-deleted; directory fsync is best-effort ("where supported").
  7. E10 scope check is the snapshot's own `session` field (`wrong-session:<actual>`), plus pointer validation (`bad-pointer:`, `missing-current`, `missing-revision:`, `pointer-revision-mismatch:`) and full parse + validateGraph on read. E11 import embeds the note bytes verbatim under `## wA`, writes rev-1 exclusively, points CURRENT at it, then round-trips through `readCurrent` and re-reads the source to prove the original bytes are unchanged.
- **Pre-existing observation:** package.json `files` lists cli.mjs/index.mjs/storage.mjs/package.json only — `src/project.mjs` (and now src/graph.mjs, src/snapshot.mjs) are not shipped by npm pack; the package is private:true and harnesses copy plugin files explicitly (LN-021 extractFrozen pattern). No package.json change was made or needed here.
- **Impact:** F/G lanes can build projection and lifecycle on a validated, scoped snapshot store. The reason strings are the stable contract — reformatting them requires updating consumers. Graph traversal in memory remains the source of truth; SQLite/FTS stays a disposable acceleration index only.

## LN-027 — M/O audit remains inconclusive and blocked

- Cards: M01–M09, O01–O06. Date: 2026-12-21.
- **Observed:** `bench/out/verdict.md` records an inconclusive M verdict: the repository has runtime/mechanism evidence but no executed paired M-track outcomes, denominators, or trial-level spend/latency dataset. `docs/research/extensions.md` records O01–O06 blocked with exact prerequisites; no external capability probe was run.
- **Impact:** M cards requiring comparative trial metrics remain unchecked; only M01 is checked for the integrity audit. All O cards remain unchecked. Protocol estimates and feasibility runs must not be promoted to comparative trial results.

## LN-026 — F lane landed: waypoint parsing, residual budget and committed-waypoint wiring (unit-proven)

- Cards: F01–F16 (docs/tasks/F-waypoint.md); F17 (bench replay after restart) deferred to the bench lane. Date: 2026-12-20. Commits: `e36d55f` (F01–F10 — src/waypoint.mjs + 16 tests), `604d1f3` (F11–F15 generic helpers computeBudget/applyBudget + src/budget.test.mjs), `854e032` (F16 — index.mjs hook wiring + cmp.test.mjs hook test), `d8317c8` (F11–F15 wire-up into projectRequest + 9 tests). `npm test` progression 166 (baseline) → 182 (F01–F10) → 207 (lane complete); the wire-up commit adds 9 tests over the `9b38606` baseline of 198.
- **API surface (frozen shape for consumers):**
  - `src/waypoint.mjs` — waypoint body parse/validate: goal, spec revision, inherited hard constraints (ancestor depth), supersedes resolution, contradiction flags, artifact revisions, failure fingerprints, evidence gate; bounded untrusted rendering as array-of-parts notes. Reason codes: `empty-goal`, `stale-spec:`, `spec-mismatch:`, `bad-constraint:<line>`, `unknown-supersedes:`, `duplicate-decision:`, `contradiction:`, `stale-artifact:`, `repeat-failure:`, `done-without-passing-evidence`, `supersedes-without-decision`, `bad-line:`, `unknown-field:`, `bad-mode:`, `bad-task:`, `bad-spec:`, `bad-evidence:<line>`, `bad-artifact:<line>`, `bad-failure:<line>`, `missing-body:`, `missing-goal`.
  - `src/project.mjs` — `projectRequest(request, binding)` now returns `{request, bypass, budget}`; `budget` is null without `binding.budget` (default off). Opt-in `binding.budget = {context, output, margin, tokenize?}`. The generic helpers `computeBudget`/`applyBudget` remain exported and tested (`604d1f3`).
  - `index.mjs` — `waypointFor(binding, active)` feeds the active path's committed waypoint body into the projection binding (F16).
- **Design decisions (recorded):**
  1. Budget arithmetic (F11): `available = context - output - envelope - current - margin` — each reserved field subtracted exactly once. Envelope = request.system/instructions/tools + every system message, each measured once; the current request is measured once and pinned last.
  2. Mandatory pinning (F12): the map note and waypoint notes are never trimmed. Overflow bypasses with `budget-overflow:<field>` (walk order output, envelope, current, margin, then map, then waypoints), and the input is returned by reference untouched — no silent truncation (design R5).
  3. Optional dropping (F13): oldest-first, whole units only. A unit is one user message or one assistant exchange (its call(s), their results, hook-time continuations). Unit-head rule: a tool message joins the preceding unit only when that unit's head is an assistant, so a parallel group (assistant with N calls + N results) is never split across units and never partially dropped.
  4. Repeated fact ids (F14) collapse first-instance-wins before dropping; the current request's id is pinned so it can never be deduped away.
  5. Tokenizer trust (F15): a missing, non-function, throwing, or non-negative-finite-violating tokenizer gives diagnostic mode (`no-tokenizer`/`bad-tokenizer`), no token claim; the projection is identical to the no-budget shape (LN-005/LN-018/LN-020 discipline).
  6. Two vocabularies intentionally coexist: the generic helpers report `bad-budget-input`/`budget-overflow:mandatory`; the wire-up reports `bad-budget`/`budget-overflow:<field>`. The wire-up measures wire strings directly; the helpers operate on pre-measured costs. Consumers must not conflate the two.
  7. F16 source: the committed waypoint body arrives on the projection binding (host-provided); index.mjs feeds exactly the active path's waypoint, and the hook-level test proves one active waypoint on the wire with B detail absent. Snapshot-store sourcing via `readCurrent` (E lane) remains available; the store-to-binding feed is a host-side concern, recorded as open for a later card.
- **Test-pattern learnings:** (1) `structuredClone` cannot carry the tokenizer function — snapshot bindings field-by-field (deep-clone data fields, keep the function by reference; `deepEqual` compares function references by identity). (2) Wire-text assertions must target the note's text directly: `JSON.stringify` escapes newlines, so a regex against serialized JSON sees a literal backslash-n, not a newline — assert `note.content[0].text` equality instead.
- **Impact:** F lane fully green except F17 (bench replay, deferred). The projection stays default-off and the budget stays default-off; the reason strings are a stable contract — reformatting requires updating consumers. The unit-head dropping rule and the pinned-mandatory overflow walk are the standing contracts for any future bounded-assembly work.