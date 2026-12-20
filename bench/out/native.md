# Native differential runtime lane (Section B: B09-B16)
generated: 2026-12-20T09:40:03.034Z — bench/run-native.mjs (zero deps, ESM, node v26.14.0, win32)
host: opencode v2.6.5 via opencode.cmd (npx cache); frozen v0.2 plugin extracted from commit 5905977 (git show index.mjs/cli.mjs/package.json — NOT current HEAD)
frozen digests: index=3da3bcb69b39d492… cli=deffada8cff2d545… package=9db0cd1dea53d525…
turn topology (recorded deviation): `run --standalone` stalls on this host after "cli starting" — serve child LISTENING but parent never connects (inspect2/3 netstat); exp1-exp5 ruled out config delta, autoupdate/models-fetch knobs, mcp and DB state. Turns are driven via the v2 HTTP API (POST /api/session, /prompt, /compact) against one long-lived `serve --hostname 127.0.0.1 --port <p>` per project (fresh DB, Basic auth); completion verified read-only from the arm DB. Manual compaction uses the real /compact endpoint.
routing strategy: B — project mirrors the global 'strata' provider as 'strataobs' (baseURL -> capture proxy); session model ref strataobs/qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated#low; every model call routed through the observer
wire chain: opencode serve -> capture proxy 1 -> bench observer (literal) -> capture proxy 2 -> http://127.0.0.1:8080/v1 (apiKey attached by observer, never recorded)
plugin symmetry: N=[omniroute-v2, bench-probe]; L=[omniroute-v2, frozen v0.2, bench-probe]; explicit arrays in both arms
compaction: {auto:true, buffer:16384} explicit; per-project limit/buffer deviations recorded inline
timeout: 120000ms per turn (spec 10-120s — HTTP turns observed ~20s, within spec); serve boot poll <= 60s; retry once on transient failure
fresh OPENCODE_DB per arm; OPENCODE_DISABLE_AUTOUPDATE=1, OPENCODE_DISABLE_MODELS_FETCH=1
markers fixture: bench/fixtures/markers.json (allowlist; this file carries markers, ids, counts, digests, usage and paraphrases only — no raw prompt bodies)

## B09
status: done
mechanism: stock arm N, one HTTP-driven turn (serve + POST /prompt); marker needle in user message identifies the main request against the allowlist fixture
findings:
- turn exit=0 wall=14537ms timedOut=false attempts=1
- one current prompt: user messages in main request=1, marker occurrences in user text=1 (expected 1)
- zero plugin markers: allowlisted markers present in system=0, '[edgeforge]' occurrences in messages=0 (expected 0)
- usage: input=7309 output=96; request bytes=30017 digest=4eff5425c916bf3c
- captures during turn=2 (title + main expected)
numbers: {"wallMs":14537,"exit":0,"attempts":1,"userMessages":1,"markerInUser":1,"pluginMarkerKinds":0,"edgeforge":0,"usage":{"inputTokens":7309,"outputTokens":96},"requestBytes":30017,"captures":2}

## B10
status: done
mechanism: manual compaction via POST /api/session/:id/compact (the real v2 endpoint; no compaction CLI flags exist); compaction-path execution evidenced by time_compacting and/or probe compaction hook events
findings:
- compact endpoint status=200 wall=12ms; time_compacting set=false; probe compaction events for session=1 (hasResult at hook=[false])
- captures during window=1; composition=[{"bytes":33102,"digest16":"ac5827745c5f848b","messages":4}]
- summary (paraphrase/shape): no summary-like message found among 4 rows
- retained facts: message rows for session=4
numbers: {"compactStatus":200,"compactWallMs":12,"compacting":null,"compEvents":1,"compHasResult":[false],"captures":1,"summaryShape":"no summary-like message found among 4 rows"}

## B11
status: done
mechanism: auto threshold: limit.context=7309 (measured B09 prompt tokens=7309), buffer=256 (lowered from 16384, recorded); threshold=context-buffer=7053
findings:
- turn exit=0 wall=19571ms timedOut=false attempts=1
- measured prompt tokens=7309; threshold=7053; prompt exceeds threshold=true
- compaction event: time_compacting=false; probe compaction events for session=1
- captures during turn=3; composition=[{"bytes":2208,"digest16":"9d8804210e4a961a","messages":2},{"bytes":29986,"digest16":"afeb43fb37fe2f44","messages":2},{"bytes":18704,"digest16":"3ce1253fbcb96c71","messages":3}]
- actual auto-compaction event observed
numbers: {"promptTokens":7309,"context":7309,"buffer":256,"threshold":7053,"compacting":false,"compEvents":1,"captures":3,"wallMs":19571,"exit":0,"attempts":1}

## B12
status: done
mechanism: frozen v0.2 plugin in arm L; host-log load evidence=true; no CMP note file present; system text measured against stock arm N (B09)
findings:
- turn exit=0 wall=15052ms timedOut=false attempts=1
- frozen plugin loaded in host log=true
- L system text=15507 chars; N system text=15421; added=86
- '[edgeforge]' occurrences in system=1; session-ID line present=true; note file present=false (expected false)
- usage: input=7331 output=18; request bytes=30068
numbers: {"wallMs":15052,"exit":0,"attempts":1,"lSystemChars":15507,"nSystemChars":15421,"addedChars":86,"edgeforge":1,"hasSessionLine":true,"noteExists":false,"frozenLoaded":true}

## B13
status: done
mechanism: same L session as B12 resumed over HTTP (POST /prompt on existing id); synthetic note at frozen-plugin path; user message repeats each fact once
findings:
- turn exit=0 wall=2544ms timedOut=false attempts=1
- frozen plugin loaded in host log=true
- note session id=ses_b12_639506 (probe-observed session ids=["ses_b12_639506"]); note bytes=364
- occurrences per fact on the wire: {"EDGE-A-TITLE":2,"EDGE-A-DETAIL-UTC":2,"EDGE-A-DETAIL-SCHEMA":2,"EDGE-B-TITLE":2,"EDGE-B-DETAIL-TIMEZONE":2,"EDGE-B-DETAIL-COLOR":2} (expected >=2: note in system + user message; 1 means the note did not reach the wire)
- facts with duplicate occurrences: 6/6
numbers: {"wallMs":2544,"exit":0,"attempts":1,"counts":{"EDGE-A-TITLE":2,"EDGE-A-DETAIL-UTC":2,"EDGE-A-DETAIL-SCHEMA":2,"EDGE-B-TITLE":2,"EDGE-B-DETAIL-TIMEZONE":2,"EDGE-B-DETAIL-COLOR":2},"dupCount":6,"noteBytes":364,"frozenLoaded":true}

## B14
status: done
mechanism: manual POST /api/session/:id/compact on the L session; summary ownership observed via probe compaction events and wire checkpoint text
findings:
- compact endpoint status=200 wall=7ms; time_compacting=null; probe compaction events=1 (hasResult at hook=[true])
- 'CMP checkpoint' occurrences on wire=0
- note file present=true; note contains '## CMP Checkpoint'=true (frozen v0.2 appends the checkpoint to the session note on compaction)
- N ownership (B10): see B10 numbers (status done)
- L ownership: frozen plugin loaded=true; result present at hook time=true; frozen plugin pre-filled event.result (probe-observed)
numbers: {"compactStatus":200,"compactWallMs":7,"compacting":null,"compEvents":1,"checkpointWire":0,"frozenLoaded":true,"anyHasResult":true,"noteExists":true,"noteHasCheckpoint":true}

## B15
status: done
mechanism: ids read read-only from per-arm SQLite (session_v2/session_message/session_part) after native returns; mechanism a = HTTP API response ids (prompt responses); mechanism b = probe JSONL ids
findings:
- digest baselines per arm: {"N":"b5470a04a73e6e67c25db213ac80b343d74135fc46f8aaeff7c39b1b6e9717cd","L":"c73e14a8a9ac2cd938c838f4b7c15f06b1b937e2eefd286ff6e4922489b02137","Nlow":"4059258b1d8de256cfafe914ffa9b887abe1fed878423eecc34d126ec76e5bb3","Llow":null}
- counts (sessions/messages/parts) per arm: {"N":[1,5,2],"L":[1,7,4],"Nlow":[1,3,2],"Llow":[0,0,0]}
- compaction flags: {"N":[{"id":"ses_b09_603341","timeCompacting":null}],"L":[{"id":"ses_b12_639506","timeCompacting":null}],"Nlow":[{"id":"ses_b11_619920","timeCompacting":null}],"Llow":[]}
- mechanism a ids=1; mechanism b ids=1; a subset of b = true
numbers: {"N":{"exists":true,"error":null,"sessionCount":1,"messageCount":5,"partCount":2,"compacting":[{"id":"ses_b09_603341","timeCompacting":null}],"idCount":7,"digestBaseline":"b5470a04a73e6e67c25db213ac80b343d74135fc46f8aaeff7c39b1b6e9717cd"},"L":{"exists":true,"error":null,"sessionCount":1,"messageCount":7,"partCount":4,"compacting":[{"id":"ses_b12_639506","timeCompacting":null}],"idCount":9,"digestBaseline":"c73e14a8a9ac2cd938c838f4b7c15f06b1b937e2eefd286ff6e4922489b02137"},"Nlow":{"exists":true,"error":null,"sessionCount":1,"messageCount":3,"partCount":2,"compacting":[{"id":"ses_b11_619920","timeCompacting":null}],"idCount":5,"digestBaseline":"4059258b1d8de256cfafe914ffa9b887abe1fed878423eecc34d126ec76e5bb3"},"Llow":{"exists":false,"error":null,"sessionCount":0,"messageCount":0,"partCount":0,"compacting":[],"idCount":0,"digestBaseline":null}}

## B16
status: done
mechanism: runtime equivalence gate: digest-multiset equality across cap1/observer/cap2, normalized-envelope equality per matched digest, direct replay to 127.0.0.1:8080 without observer
findings:
- requests: cap1=9 observer=9 cap2=9; digest multisets equal=true
- envelopes compared=9; all equal=true
- direct replay status=200; usage=null
- observer equivalent at runtime — live claims unblocked
numbers: {"cap1":9,"observer":9,"cap2":9,"sameCounts":true,"compared":9,"envelopesEqual":true,"directStatus":200}


## Findings summary

- B09: done — turn exit=0 wall=14537ms timedOut=false attempts=1
- B10: done — compact endpoint status=200 wall=12ms; time_compacting set=false; probe compaction events for session=1 (hasResult at hook=[false])
- B11: done — turn exit=0 wall=19571ms timedOut=false attempts=1
- B12: done — turn exit=0 wall=15052ms timedOut=false attempts=1
- B13: done — turn exit=0 wall=2544ms timedOut=false attempts=1
- B14: done — compact endpoint status=200 wall=7ms; time_compacting=null; probe compaction events=1 (hasResult at hook=[true])
- B15: done — digest baselines per arm: {"N":"b5470a04a73e6e67c25db213ac80b343d74135fc46f8aaeff7c39b1b6e9717cd","L":"c73e14a8a9ac2cd938c838f4b7c15f06b1b93
- B16: done — requests: cap1=9 observer=9 cap2=9; digest multisets equal=true

## Blocked items

- none
