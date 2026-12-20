# D Feasibility runtime notes (Section D)

Scope: cards D01, D02, D13–D18 of the D feasibility lane (docs/tasks/D-feasibility.md). Harness `bench/run-hooks.mjs` (commit `c56d224`) plus additive envelope recording in `bench/probe.mjs` (per-message `Object.keys` + content kind; justified by the run-2 root-cause diagnosis below). Evidence of record: **run 3**, HEAD `6fc7483` @ 2026-12-20T12:06:12.090Z, `npm test` 131/131. Plugin digests (run 3): package.json=`9468279ab59ac4ee`, index.mjs=`2887847b296a46e3` (matches LN-022), cli.mjs=`3768ca5b5a10f65f`, storage.mjs=`fb6df2cdba42eeef`, src/project.mjs=`966ff6eb903afd81` (post-fix). Topology: B-2 serve+HTTP (LN-021) — capture proxy cap1→cap2→`127.0.0.1:8080/v1`, one long-lived serve per project, probe plugin records hook events to `probe.jsonl`. Provider `strataobs` (model `qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated#low`), host build per `session_v2.version` 2.6.5. Arms: **P** = `{agents:['build']}` + projection binding on restart; **C** = `{agents:[]}` (control, projection off). Per design R5, every bypass is reported with a reason and is never claimed as a successful projection; statuses below are the harness-recorded statuses, with post-run forensics clearly labelled.

Evidence files (markers/ids/digests/timings only, no raw prompt bodies):
- Run 3 log: `%TEMP%\ef-hooks-run3.log` (card lines + `EVIDENCE` JSON); dump `%TEMP%\ef-hooks-replays\1797768629252.json`.
- Run 2 log: `%TEMP%\ef-hooks-run2.log`; dump `1797766836718.json`. Run 1 log: `%TEMP%\ef-hooks-run1.log`; dump `1797764888825.json`.
- Arm state: `%TEMP%\ef-hooks-P-U7Gwkh\` (bench.db: 24 sidP rows + 3 sidX rows; probe.jsonl: 11 events), `%TEMP%\ef-hooks-C-ZWdAj8\` (bench.db: 9 rows; probe.jsonl: 3 events).

## Run history (why run 3 is the evidence of record)

- **Run 1** (HEAD `1c78c38`, src/project.mjs digest `611f9eb72cbd8f09`, 11:07:08Z): D01 **blocked** — `harness error: serve not ready within 60s (port 4979)`; the cold serve exceeded the 60s readiness deadline (LN-021 observed 1–60s). Lane stopped at D01; D02–D17 skipped; D18 notes-only. Recorded as-is.
- **Run 2** (HEAD `1c78c38`, same pre-fix digest, 11:27:33Z): D01 **done** (T1 exit=0 19242ms, prompt-id honoured), but every projected turn failed: T4 exit=124 at 121460ms (120s timeout), T5–T8 likewise; D02 partial (`postProbeIds=0 missingProbe=5 missingDb=0 t4Success=false`), D13 skipped, D14 partial (`parity=false`, drift clean), D15 partial (no tool_calls exercised, `t5Success=false`), D16 partial (no main capture), D17 partial (`xSelf=1 pSentinel=null t8Success=false`); D18 notes-only.
  - **Root cause (fixed, commit `6fc7483`):** `src/project.mjs` inserted the map/waypoint note messages with **string** content; the host transform maps every message content (`s.content.map(...)`), so each projected request crashed at send time — the turn never reached the model, hence the 120s timeouts and the absence of post-restart probe events. Fix applied at both insertion sites: content becomes `[{type:'text', text: ...}]` (array). `src/project.test.mjs` waypoint predicates updated with a `noteText` helper accepting string or array content; 131/131 green. This is the documented justification for the only plugin-source change in the lane.
- **Run 3** (HEAD `6fc7483`, post-fix digest, 12:06:12Z, exit 0, ~4m17s): evidence of record for every card below. T4–T8 all succeed (11.5–63.6s) instead of timing out, confirming the fix.

## D01 — Mutable request surface (done)

Recorded: **done**, reason `prompt-id behaviour: honoured`, `proof=true`.

- T1 exit=0, 14187ms; `apiMessageId=msg_00000000000100000000000001` equals the pre-assigned `promptIdFor(1)` → the host honours an explicit prompt `id` (`promptHonored=true`, `promptIdRejected=false`).
- Wire (T1 main capture): system=14405 chars; `EDGE-D01-MUTABLE`=1; A-title=1; B-title=1; `[edgeforge]`=2 (guide=1 + active-session line=1); `Active session ID`=1 — synthetic note facts reach the request, so the surface is mutable.
- Envelope observation: all 9 host conversation messages (probe events T1–T3) carry exactly the fields `["id","role","content"]`; the system prompt is a separate envelope field, not a messages entry. The injected note message (post-restart events) carries `["role","content"]` with `id=null` and array content — matching the host transform contract (see run-2 root cause).
- `agentsObserved=["build","build","build"]`; `ownedIdsAfterPhase1=9` → lane opens (`laneOpen`).

## D02 — Stable public IDs across restart (partial; measurement artifact explained)

Recorded: **partial**, reasons `ids not stable across restart (missingProbe=2 missingDb=0 t4Success=true); prompt-id behaviour at T4: honoured`.

- Numbers: `preProbeIds=5 preDbIds=9 postProbeIds=5 postDbIds=12 missingFromProbe=2 missingFromDb=0 httpSessionStatus=200 httpMessageIds=null restartMs=1299 restarts=1`. T4 exit=0 11520ms, `apiMessageId=msg_00000000000100000000000004` = `promptIdFor(4)` → prompt-id honoured across the restart as well; `t4RowIds=[msg_00000000000100000000000004, msg_29358fcbc001Fk7aAN20I0Jk14, msg_293591cba001NdZ5dHDWXe9Z2C]`.
- Forensics (post-run, does not re-grade): the 2 "missing" probe ids are `msg_00000000000100000000000001` (T1 user) and `msg_2935871db001sgVPHWiodEhE1V` (T1 assistant) — exactly T1's exchange, which the harness binds to **path B** (phase-1 loop assigns all T1 rows to PATH_B). T4's request was **projected** (probe event [3]: injected system note with `id=null` + path-A history only), so path-B ids are legitimately absent from that wire view. The gate computes `postIds` from post-restart context events only; the union across **all** post-restart events (the unprojected T5-second/T6/T7/T8 requests carry the full history) shows missing=0. The DB side proves true persistence stability: `missingDb=0` — all 9 pre-restart ids present afterwards (postDbIds=12 = 9 pre + 3 new T4 rows).
- Conclusion: the runtime kept every id stable; the gate conflates projection filtering with instability. The D02 stop condition (path binding ambiguous) was **not** triggered — the lane continued. Status stays `partial` per R5 (no retroactive re-grade without a harness change).

## D13 — A return at provider boundary (skipped)

Recorded: **skipped**, reason `lane stopped before D13 (D01/D02 not done)`.

- Gate: `!laneOpen || results.D02?.status !== 'done'`. D01 **was** done; the actual blocker was D02's partial status (the static reason string is therefore slightly misleading — recorded as-is). The provider-boundary inspection (projected request carries A, B detail absent) did not run as a dedicated card; partial coverage exists via the D15/D16 wire observations below.

## D14 — Stored IDs vs native append control (partial; measurement artifact explained)

Recorded: **partial**, reason `drift detected (dupP=false dupC=false crossLeak=0 probeNotPersisted=0 parity=false)`.

- Numbers: `compositionP={user:4,assistant:4,idle:4}` pRows=12; `compositionC={user:3,assistant:3,idle:3}` cRows=9; `dupP=false dupC=false crossLeak=0 probeNotPersisted=0 parity=false`.
- All drift signals D14 tests are clean (no duplicate ids per arm, zero cross-arm leak, every probe id persisted). `parity` compares row-type totals, so a single missing turn on either arm breaks it.
- Forensics: arm C ran 4 turns (prompt ids 100–103) but **turn 100 left zero rows of any type** and no probe wire event — arm C's first wire event (12:07:05.546Z) carries user id `msg_00000000000100000000000101`, not `...0100`; turns 101–103 are complete (3 events at 12:07:05.5/12:07:11.3/12:07:21.3Z, ids `...0101/0102/0103`). Turn 100 was arm C's first touch (cold `ensureServe`; `makeProjectReal` does not pre-start serve) and failed in ≲1.5s — the timing rules out the 120s prompt-timeout path, so the failure was before any wire request (session creation `GET 404 → POST /api/session` ×2, or the prompt POST, against a just-spawned serve). The harness discards `runTurn`'s rec in the D14 loop and the dump carries no stderr lines, so the exact status is **not recorded** (R5: absence recorded with reason).
- Cross-run note: run 2's `parity=false` had a different cause — arm P's T4 timed out pre-fix (`compositionP={user:4,assistant:3,idle:4}` pRows=11 vs C 4/4/4=12; arm C completed all 4 turns because it never projects). The parity gate is sensitive to any single-turn anomaly on either arm, not to drift; drift signals were clean in both runs.

## D15 — Parallel tools: group integrity (done)

Recorded: **done**, no reasons.

- T5 exit=0 16454ms (`apiMessageId=msg_00000000000100000000000005`, prompt-id honoured); T6 exit=0 26041ms. Wire window (startT5→end of D15): 3 captures, `totalCalls=4 totalResults=4 orphans=0 unclosed=0 duplicates=0 allOrdered=true` — every call id has exactly one result, every result traces to a call, assistant precedes its results, no duplicates, no reordering. `bypassLineCount=2`.
- `toolCallEvidence` (assistant row data): `hasToolCallsField=true, bashMentions=0, detailMentions=0` — recorded as-is; the gate used the wire checks above, not this field.
- Bypass attribution (probe forensics): event [4] (T5 first call) was **projected** (system note `id=null`, path-B excluded); event [5] (T5 second call, 12:07:52.992Z, 12 msgs) and event [6] (T6, 12:07:58.211Z, 13 msgs) **bypassed** — both carry tool messages whose hook-time fields are `["role","content"]` with **no `tool_call_id`**, which trips the envelope validator (`src/project.mjs` line 106: `role==='tool' && !tool_call_id` → `unknown-envelope:<index>`; the envelope loop runs before the current-message check). The 2 counted `bypassed` lines at D15 end = T5-second + T6 (counted before T7 ran). Observed envelope asymmetry: hook-time tool messages lack `tool_call_id` while the final wire body carries it (the D15 result count read `m.tool_call_id` from the captured bodies) — the host appears to normalise the tool envelope after the context hook (inference; both observations recorded). Group integrity is proven at the wire regardless of whether projection fired on a given request.

## D16 — After native compaction: summary retention + contamination (done; caveats recorded)

Recorded: **done**, reasons `B detail resurrected via the native summary (count=9); filtering not proven for summary mode` and `summary message id not found in the post-compaction request`.

- Numbers: `compactStatus=200 compactWallMs=2028 compactingSet=false compEvents=1` (probe compaction co-signal fired at 12:08:21.429Z — native summary path runs, plugin does not replace it, per C20); summary row found and bound to path A: `msg_2935a5896001ROLsf9wkno2m7u` (type=compaction). T7 exit=0 63608ms (`apiMessageId=msg_00000000000100000000000007`, prompt-id honoured). `summaryPresent=false`. `restarts=4`.
- T7 wire counts (main capture, 32162 bytes / 16 msgs): `EDGE-A-TITLE=6, EDGE-A-DETAIL-UTC=2, EDGE-A-DETAIL-SCHEMA=10, EDGE-B-TITLE=3, EDGE-B-DETAIL-TIMEZONE=9, EDGE-B-DETAIL-COLOR=0` → `bDetailContamination=9`, `bTitleCount=3`.
- Forensics: the compaction row's data is `{time, status:"failed", reason:"manual", error:{type:"compaction.interrupted", message:"Compaction was interrupted"}}` (created 12:08:21.405Z, updated 12:08:25.575Z) — **no summary text was ever written**. The restart immediately after the co-signal kills serve mid native-summary (same harness artifact in runs 2 and 3), hence `summaryPresent=false` is the honest observation, not a retention failure of the plugin. T7's request **bypassed** projection (probe event [8], 15 msgs, no system note; tool messages again lack `tool_call_id` → `unknown-envelope`), so the full unfiltered history (T1–T6, including B detail) reached the wire — the count=9 reflects full history, not necessarily summary resurrection. **Summary-mode filtering is neither proven nor disproven by this run**; the recorded reasons stand as-is per R5.

## D17 — Cross-session sentinel (done)

Recorded: **done**, no reasons.

- T-x on session X (`ses_d_x_372215`): exit=0 7564ms, `xSelfCarries=1` — the sentinel `EDGE-D17-SENTINEL` appears in X's own request (marker exercised). X's request (probe event [9], 12:09:28.299Z, 1 msg) carries a **host-generated** id (`msg_2935b5dbd001WeruvmBFlY3KWv`; no prompt id pre-assigned for T-x) which is not in the binding → bypass reason `unmapped-id:msg_2935b5dbd001WeruvmBFlY3KWv` — the single `unmapped-id` line counted (`unmappedIdBypassLines=1`). Unmapped ids are reported, never silently dropped or guessed.
- T8 on session P: exit=0 51811ms (`apiMessageId=msg_00000000000100000000000008`, prompt-id honoured), `pSentinelCount=0`, `zeroCrossSession=true` — session P's request (probe event [10], 17 msgs; bypassed unprojected due to tool-message envelope) carries zero sentinel markers: session X's messages do not leak into session P's request. Cross-session isolation proven at the wire.

## D18 — Decision: notes-only

Recorded gates: `d01=true d02=false d13=false d14=false d15=true d16=true d17=true`; blocking = `["d02","d13","d14"]` (GO list: d01, d02, d13, d14, d17); **decision: notes-only**, with reasons linking D02/D13/D14 verbatim (see EVIDENCE JSON).

- The three blocking gates are, on forensics, measurement artifacts rather than runtime failures: D02's gate conflates projection filtering with instability (DB side proves stability); D13 was skipped solely because its gate reads D02's status; D14's parity broke on arm C's cold-start first-turn loss while every drift signal stayed clean.
- Per R5 the harness-recorded statuses are the record; a GO re-grade would require harness changes (post-restart id union across all events; capture `runTurn` rec in the D14 loop; D13 gate wording) and a re-run — out of scope for this lane. Additionally, D16's summary-mode filtering remains unproven because compaction was interrupted (no native summary completed), so even with d02/d13/d14 resolved, a GO would need a completed native summary.
- Decision scope: this host build (2.6.5) + `strataobs` provider at the captured endpoint, this harness and option set. No claim beyond it.

## Status summary

| Card | Recorded status (run 3) | Key evidence |
|---|---|---|
| D01 | done | mutable surface proven; prompt-id honoured; envelope `["id","role","content"]` |
| D02 | partial | missingProbe=2 = path-B T1 exchange (projection filtering); missingDb=0; binding unambiguous |
| D13 | skipped | gate requires D02 done (static reason names D01/D02) |
| D14 | partial | parity=false from arm C turn-100 zero rows (cold start, rec discarded); dup/crossLeak/probe clean |
| D15 | done | 4 calls / 4 results, orphans=0 unclosed=0 duplicates=0 allOrdered=true; bypassLineCount=2 (unknown-envelope) |
| D16 | done (caveats) | co-signal fired; compaction interrupted (no summary); T7 bypassed → full history; filtering not proven for summary mode |
| D17 | done | xSelf=1, pSentinel=0, unmappedIdBypassLines=1 |
| D18 | notes-only | blocking d02/d13/d14; forensics above; re-grade needs harness change + re-run |