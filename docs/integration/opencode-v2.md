# OpenCode V2 Integration

## Supported version matrix (verified)

| Host / provider | Mode | Evidence | Result | Limits |
|---|---|---|---|---|
| OpenCode `2.6.5` / `strataobs` | Projection enabled, `agents: ["build"]` | D18 run 5, `bench/out/hooks.md` (HEAD `888217f`, `npm test` 136/136) | **GO** | Projection-side filtering only; native-summary filtering is not proven. |
| OpenCode `2.6.5` / `strataobs` | Control, `agents: []` | D14 arm C in the same run | Supported as host/control behavior | No EdgeForge projection. |
| OpenCode `2.6.4` | Plugin discovery observation | Prior runtime observation | Loaded | Not the current support decision; no provider-boundary claim. |

The D18 GO covers this host/provider pair and the tested projection arm only. It is not a general provider, model, or host compatibility claim. Other hosts, providers, model checkpoints, and private/proxy APIs are **unsupported/unverified**. Do not infer support from unit tests.

## Verified foundation

The default export registers `context.agent.transform`, native `session.context`, and `session.compaction`; `dispose()` releases registrations exactly once. Unit evidence covers hook loading, scoped agents, bounded injection, checkpoint deduplication, storage guards, and package manifests. The runtime trace additionally proves mutable provider-boundary requests, stable IDs across reload, A projection with B detail absent, tool-call/result integrity, native-append parity, and zero cross-session marker leakage (D01–D18, run 5).

## Feasibility result and caveat

Run 5 passed all seven D18 gates: D01, D02, D13, D14, D15, D16, and D17. The post-compaction request retained the native summary, but B detail reappeared in that native summary (`bDetailContamination=3`). Therefore EdgeForge must not claim filtering of native-summary content.

Adding a note to `event.system` is not equivalent to removing irrelevant task history. The supported claim is bounded, opt-in projection on the tested surface, not universal CMP navigation or selective filtering in every host summary path.

## Runtime observation

The plugin was observed loaded from `index.mjs`. CLI output alone does not expose the final system prompt; provider-boundary or hook-level inspection is required. Evidence artifacts contain markers, IDs, digests, and timings rather than raw prompt bodies.
