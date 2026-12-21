# Native paired baseline — offline preparation only

From the repository root with Node 22+, run:

```sh
node bench/run-hypothesis-native.mjs
node bench/verify-offline.mjs
```

The second command runs the [portable offline checks](offline-results.md). The first command validates the driver registry and emits a plan for every distinct hypothesis/case/replicate in the research matrix. It does not start a server, call a model, or write measurements. A successful exit validates preparation only. All native controls remain BLOCKED. The previous failed connection was to an unverified route and does not show that OpenCode itself failed.

H6 and H7 direct-local diagnostics are not native controls. H6 scores the reported cause, not a patch. H7 supplies the selected probe's fixture observation and counts both calls on a completed exchange. The offline tests check contracts, not model quality. Do not treat the generic behavioral task catalog as a repository execution environment.

Before any native comparison, verify the installed OpenCode version and its documented CLI or SDK with a real isolated workspace. Require matched tasks, budget enforcement, actual usage, diff digest, independent tests and hidden grading. Do not accept grades from the evaluated model. Follow the [campaign contract](campaign.md) before live trials.

## Verify delivery without generating an answer

```sh
node bench/verify-wire.mjs
node bench/verify-wire.mjs /absolute/path/to/opencode
```

Use the executable itself (on Windows, the `.exe`, not a shell wrapper). Add `H6` as the last argument to check just that hypothesis. Direct-only mode reports `native:null`. Both modes start a temporary loopback receiver that rejects all requests with HTTP 400. A pass requires the pinned model name, completion path and exactly one matching user message. No model answers, real token usage or grader results are produced. The native CLI uses a temporary home, a dedicated provider, denied tools, `--pure`, a fixed title and stdin. No remote endpoint or running Strata is required. A mismatch fails the check; do not fall back to another model.

Lab observation: Node 22.22.2, Linux x64, OpenCode 1.19.6. The positional CLI argument introduced extra JSON quoting; stdin preserved the exact user content. [Captured hashes](wire-delivery.jsonl) cover 33 development cells across H1–H9. Compare the hashes on the target host before benchmarking. This does not verify OpenCode 2.6.5, generated answers, permission enforcement, actual resume or full prompt equivalence (the host adds system instructions). H1 notes and H5 ordering are static controls. H7 twins share the blind first prompt; the observation step requires a real probe choice. H8 silence and triggered match before a trigger. H10 needs paired held-out results and is never sent as a self-grading prompt. The generic Direct adapter reports transport only; use independent graders for quality.
