# G Lifecycle

[Dispatch rules](README.md) · [Design](../design/cmp.md) · [Benchmark](../bench/protocol.md)

- [x] **G01** | `src/lifecycle.mjs` | Count inactivity by user turns ⇒ tool retries do not age path
- [x] **G02** | `src/lifecycle.mjs` | Demote inactive full to preserved ⇒ waypoint retained
- [x] **G03** | `src/lifecycle.mjs` | Archive at configured threshold ⇒ test threshold minus one and equality
- [x] **G04** | `src/lifecycle.mjs` | Reject inverted thresholds ⇒ config error before state change
- [x] **G05** | `src/lifecycle.mjs` | Protect live children ⇒ parent eviction refused
- [x] **G06** | `src/lifecycle.mjs` | Protect live dependency targets ⇒ referenced leaf not evicted
- [x] **G07** | `src/lifecycle.mjs` | Evict eligible leaf from view ⇒ snapshot still readable
- [x] **G08** | `src/lifecycle.mjs` | Restore evicted waypoint ⇒ same evidence digest
