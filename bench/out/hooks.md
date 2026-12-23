# D Feasibility runtime notes (Section D)

Scope: cards D01, D02, D13–D18 of the D feasibility lane (docs/tasks/D-feasibility.md). Harness `bench/run-hooks.mjs` plus additive envelope recording in `bench/probe.mjs` (per-message `Object.keys` + content kind). Evidence of record: **run 5**, HEAD `888217f` @ 2026-12-20T15:02:18.038Z, `npm test` 136/136. Plugin digests (run 5): package.json=`9468279ab59ac4ee`, index.mjs=`2887847b296a46e3` (matches LN-022), cli.mjs=`3768ca5b5a10f65f`, storage.mjs=`fb6df2cdba42eeef`, src/project.mjs=`652b61f4263f762b` (changed by the envelope relaxation; the other four unchanged from run 3). Topology: B-2 serve+HTTP (LN-021) — capture proxy cap1→cap2→`127.0.0.1:8080/v1`, one long-lived serve per project, probe plugin records hook events to `probe.jsonl`. Provider `strataobs` (model `qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated#low`), host build per `session_v2.version` 2.6.5. Arms: **P** = `{agents:['build']}` + projection binding rebuilt from learned DB ids at every restart; **C** = `{agents:[]}` (control, projection off). Per design R5, bypasses are reported with a reason; statuses below are the harness-recorded statuses.

**Decision: GO** (run 5). All seven blocking gates pass — see D18 below. This supersedes the run-3 notes-only decision.

Evidence files (markers/ids/digests/timings only, no raw prompt bodies):
- Run 5 log: `%TEMP%\opencode\run5-log.txt`; dump `%TEMP%\ef-hooks-replays\1797779321466.json`. Arm P: `%TEMP%\ef-hooks-P-xZyIpO\` (bench.db + probe.jsonl, 19 events); arm C: `%TEMP%\ef-hooks-C-RixOac\`.
- Run 4 log: `%TEMP%\opencode\run4-log.txt`; dump `1797778272754.json` (superseded — see regrade below).
- Run 3 log: `%TEMP%\ef-hooks-run3.log`; dump `1797768629252.json`. Run 2 log: `%TEMP%\ef-hooks-run2.log`; dump `1797766836718.json`. Run 1 log: `%TEMP%\ef-hooks-run1.log`; dump `1797764888825.json`.

## Run history and the regrade

- **Run 1** (HEAD `1c78c38`): D01 **blocked** — `serve not ready within 60s`; lane stopped. Recorded in LN-023.
- **Run 2** (HEAD `1c78c38`): D01 done but every projected turn crashed at send time. **Root cause (commit `6fc7483`):** `src/project.mjs` inserted the map/waypoint note with **string** content; the host transform maps every content (`s.content.map(...)`), so each projected request crashed. Fixed to array content `[{type:'text', text: ...}]` at both insertion sites. Recorded in LN-023.
- **Run 3** (HEAD `6fc7483`): evidence of record for the notes-only decision. Blocking gates d02/d13/d14, each traced to a harness artifact rather than a runtime failure: D02 read `postIds` from the first post-restart event only (path-B ids legitimately absent from that projected view); D13 was skipped solely because its gate read D02's status; D14's parity broke on arm C's cold-start turn-100 zero-row loss with the `runTurn` rec discarded. D16's compaction was interrupted (`compaction.interrupted`, no summary text) so summary retention could not be observed.
- **Regrade lane (commits `e6c5cb3` + `888217f`):** harness fixes resolving the run-3 artifacts, plus a plugin envelope relaxation.
  - `ensureServe` readiness deadline 60s → 120s with one bounded retry; records `serveRetries` and the first attempt's error (D14).
  - D02 stores pre-restart ids (`preProbeIds`/`preDbIds`) and restart/T4 timestamps; the final verdict is deferred to a final-evaluation phase that unions ids across **all** post-restart context events (`numbers.interim` vs `numbers.final`).
  - D13 evaluation moved to the final phase (gates on D02's final status with a dynamic skip reason; bounded T4 window `[windowStart, windowEnd]`; bypass lines filtered to the T4 window).
  - D14 records the serve outcome and per-turn recs (`exit/success/ms/promptStatus/timedOut/stderr`) with failed-turn reasons; arm C serve readiness is ensured before the turn loop.
  - D16 polls the compaction row to completion (`waitForSummary`, 60s deadline) before restarting serve, and observes summary retention via the row id or summary text.
  - D18 blocking filter now includes d15/d16.
  - **Envelope relaxation (`src/project.mjs`, commit `e6c5cb3`):** hook-time tool continuations (`role:'tool'` without `tool_call_id`) are accepted as pass-through — exempt from the strict envelope check and id mapping, never paired by inference, inheriting the fate of the nearest preceding assistant positionally (bypass `unpaired-tool:<index>` if none), and a trailing unpaired tool is accepted as the current request. All other envelope checks unchanged. 5 unit tests added (`src/project.test.mjs`).
- **Run 4** (HEAD `e6c5cb3`): D18 **GO** — all seven gates passed. Post-run forensics revealed D16's `summaryPresent` check was a false negative: it compared the **raw** summary-text prefix against `JSON.stringify` wire text (newlines/quotes escaped), and the wire serialization omits message ids, so both branches failed even though the summary was on the wire (probe context event carried the summary message; the post-compaction capture had 3 messages; B-detail markers were present).
- **Run 5** (HEAD `888217f`, `summaryPresent` fix): the definitive evidence of record. D18 **GO**, all seven gates pass. `summaryPresent=true`. Run 4 is superseded.

## D01 — Mutable request surface (done)

- T1 exit=0; `apiMessageId=msg_00000000000100000000000001` equals the pre-assigned `promptIdFor(1)` → the host honours an explicit prompt `id` (`promptHonoured=true`, `promptIdRejected=false`).
- Wire (T1 main capture): system=14405 chars; `EDGE-D01-MUTABLE`=1; A-title in system=1; B-title in system=1; `[edgeforge]` count=2; active-session line=1. Synthetic markers reach the request → the surface is mutable (`proof=true`).
- Envelope: every host conversation message (probe events T1–T3) carries exactly `["id","role","content"]`; the injected note message carries `["role","content"]` with `id=null`. `ownedIdsAfterPhase1=9`; `agentsObserved=["build","build","build"]` → lane opens.

## D02 — Stable public IDs across reload (done)

- The final-evaluation phase unions ids across **all** post-restart context events. Run 5: `preProbeIds=4 preDbIds=9`; final `postRestartEvents=7 postProbeIds=15 postDbIds=26 missingFromProbe=0 missingFromDb=0`. Every pre-restart id is present after the restart → path binding is unambiguous.
- T4 (the apply turn, after the restart) exit=0; `apiMessageId=msg_00000000000100000000000004` = `promptIdFor(4)` → the prompt id is honoured across the restart. `httpSessionStatus=200`, `restartMs=1154`, `restarts=1`.
- The interim read (first post-restart event only) showed `missingFromProbe=2` — T1's user/assistant ids, which belong to path B and are legitimately absent from T4's projected view. The final union across all post-restart events (including the unprojected native-view requests) resolves them to 0. This is the artifact run 3 could not clear; it is now cleared by the harness change.

## D13 — A return at provider boundary (done)

- Gate: `laneOpen && D02 final status === 'done'`. Both hold, so D13 is evaluated (run 3 skipped it only because D02 was not done).
- T4 window capture (bounded `[windowStart=4, windowEnd=5]`): system=14405 chars; `[CMP map]` present (`mapPresent=true`) reading `path-a Export [active]` / `path-b Docs [preserved]`.
- Marker counts at the provider boundary: `EDGE-A-TITLE` system=1 / nonSystem=2; `EDGE-A-DETAIL-UTC` nonSystem=1; `EDGE-A-DETAIL-SCHEMA` nonSystem=1; `EDGE-B-TITLE` system=1 / **nonSystem=0**; `EDGE-B-DETAIL-TIMEZONE`=0; `EDGE-B-DETAIL-COLOR`=0.
- `projection: applied=true, aPresent=true, bDetailAbsent=true, bTitleNonSystem=0` → path A is projected at the boundary and B detail is absent. The D13 condition (A present, B detail absent) is met.

## D14 — Stored IDs vs native append control (done)

- Arm C serve came up (`serve.ok=true`, port 4934) and **all four turns succeeded**: `turnRecs` for turns 100–103 each `exit=0, success=true, promptStatus=200, timedOut=false, stderr=null`. (Run 3 lost turn 100 to a cold-start serve failure; the readiness retry is the safety net — in run 5 the serve was already up on the recorded outcome.)
- Composition parity: `compositionP={user:4,assistant:4,idle:4}` equals `compositionC={user:4,assistant:4,idle:4}`; `pRows=12 cRows=12`. `dupP=0 dupC=0 crossLeak=0 probeNotPersisted=0 parity=true` → no extra drift against the native-append control.

## D15 — Parallel tools: group integrity (done)

- T5 exit=0; `apiMessageId=msg_00000000000100000000000005` = `promptIdFor(5)`. Wire window (3 captures): `totalCalls=4 totalResults=4 orphans=0 unclosed=0 duplicates=0 allOrdered=true` — every call id has exactly one result, every result traces to a call, assistants precede their results, no duplicates, no reordering.
- `bypassLineCount=1`: the single T5-second native-view request (probe event [5], `projected=false`). With the envelope relaxation, the hook-time tool messages pass through under their assistant's fate (probe event [6]/T6 is `projected=true` **with** the two tool messages retained), so the previous `unknown-envelope` bypasses no longer occur.
- `toolCallEvidence`: `hasToolCallsField=true` on the T5 assistant row (the host records the tool calls); `bashMentions=0 detailMentions=0`. The gate rests on the wire checks above, which pass.

## D16 — After native compaction (done; caveat recorded)

- `compactStatus=200`, `compEvents=1` (probe compaction co-signal fired). `waitForSummary` polled the compaction row to completion: `outcome=completed, lastStatus=completed, summaryTextChars=1367, wallMs=10046` — the run-2/run-3 interruption artifact is cleared. Summary row `msg_293fe8b0a001BQJcEk0MGMpb7b` (type=compaction), bound to path A.
- T7 (post-compaction) exit=0; `apiMessageId=msg_00000000000100000000000007` = `promptIdFor(7)`. `summaryPresent=true` (the summary row id / summary text is present in the post-compaction wire request — the run-4 false negative is fixed).
- T7 wire counts: `EDGE-A-TITLE=3, EDGE-A-DETAIL-UTC=1, EDGE-A-DETAIL-SCHEMA=6, EDGE-B-TITLE=2, EDGE-B-DETAIL-TIMEZONE=3, EDGE-B-DETAIL-COLOR=0`. **Caveat:** `bDetailContamination=3` — the native summary resurrects B detail (it summarises the raw history, which carried B markers from T1/T5), so projection-side filtering is **not proven for summary mode**. `bTitleCount=2`. `restarts=4`.

## D17 — Another session sentinel (done)

- T-x on session X exit=0; `xSelfCarries=1` — the sentinel `EDGE-D17-SENTINEL` appears in X's own request (marker exercised). T8 on session P exit=0; `pSentinelCount=0`, `zeroCrossSession=true` — session X's messages do not leak into session P's request.
- `unmappedIdBypassLines=9`: ids absent from the binding are reported as `unmapped-id:<id>` bypasses (never silently dropped). The count reflects session X's tool-call loop, whose assistant/tool ids are not in the P binding; it is recorded, not a gate failure (the gate is zero cross-session markers, which holds).

## D18 — Support decision (GO)

- Gates: `d01=true d02=true d13=true d14=true d15=true d16=true d17=true`. Blocking filter `['d01','d02','d13','d14','d15','d16','d17']` (now includes d15/d16). `blocking=[]` → **decision: GO**.
- Every run-3 blocker is cleared: D02 stable across reload (final union missing 0/0); D13 projection applied with A present and B detail absent; D14 parity holds against the control; D15 groups intact; D16 summary retained (caveat: B detail resurrected in summary mode); D17 zero cross-session markers.
- Decision scope: this host build (2.6.5) + `strataobs` provider, projection enabled on arm P. The summary-mode caveat (D16) is published with the GO; it limits the claim to projection-side filtering, not native-summary content.

## Status summary

| Card | Recorded status (run 5) | Key evidence |
|---|---|---|
| D01 | done | mutable surface proven; prompt-id honoured; envelope `["id","role","content"]` |
| D02 | done | final union across 7 post-restart events: missingProbe=0, missingDb=0; T4 prompt-id honoured |
| D13 | done | projection applied; A present, B detail absent, B title nonSystem=0 |
| D14 | done | parity=true; arm C all 4 turns succeeded; compositionP=compositionC |
| D15 | done | 4 calls / 4 results, orphans=0 unclosed=0 duplicates=0 allOrdered=true; bypassLineCount=1 |
| D16 | done (caveat) | summary completed (1367 chars), summaryPresent=true; B detail resurrected count=3 — filtering not proven for summary mode |
| D17 | done | xSelf=1, pSentinel=0, zeroCrossSession=true; unmappedIdBypassLines=9 (reported, not a gate) |
| D18 | **GO** | blocking=[]; all seven gates true |