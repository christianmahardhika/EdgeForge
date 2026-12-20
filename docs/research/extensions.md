# O extensions — evidence status

Date: 2026-12-21

All O cards are **blocked**. No unsupported external capability probe was run, and no extension is treated as locally testable merely because related implementation code exists. Existing graph and projection unit tests prove local contracts, not the requested performance or external capability claims.

| Card | Status | Exact evidence prerequisite |
|---|---|---|
| O01 | **[ ] BLOCKED** | Need a fixed Markdown corpus-size ladder, corpus hash, lookup workload, warm/cold-run policy, environment, and repeated measured timings sufficient to report p95 before indexing. No such corpus/timing dataset is present. |
| O02 | **[ ] BLOCKED** | Need a disposable SQLite index/rebuild harness, fixed graph fixtures and queries, index-removal/rebuild records, and a comparison proving identical answers after removal. Current graph code is in-memory/unit-tested; it is not this experiment. |
| O03 | **[ ] BLOCKED** | Need the same frozen lookup workload and corpus, an implemented FTS and direct-symbol path, exact-match oracle, miss counts, and paired latency samples for the requested comparison. No FTS experiment or latency denominator is present. |
| O04 | **[ ] BLOCKED** | Need a defined optional local semantic candidate implementation/model, held-out queries with frozen gold paths, candidate rankings, recall denominator, wrong-path cost, and failure handling. No semantic candidate or holdout dataset is present. |
| O05 | **[ ] BLOCKED** | Need an embeddings-enabled and embeddings-unavailable run over identical frozen inputs, deterministic seeds/configuration, and byte/semantic output comparison. No embeddings path or paired run evidence is present. |
| O06 | **[ ] BLOCKED** | Need an independently authorized, reproducible Kiro public-context-surface probe and captured capability result. No local Kiro installation/API evidence exists in this repository; no parity assumption is made. |

## Local evidence that does not clear these cards

`src/graph.mjs`, `src/snapshot.mjs`, `src/project.mjs`, and their tests provide implementation/unit evidence for graph validation, snapshot I/O, projection, and budgets. `bench/out/hooks.md` and `bench/out/native.md` provide OpenCode host/runtime evidence. None supplies the missing O01–O06 experiment prerequisites above.
