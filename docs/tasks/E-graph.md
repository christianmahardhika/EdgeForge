# E Session graph

[Dispatch rules](README.md) · [Design](../design/cmp.md) · [Benchmark](../bench/protocol.md)

- [x] **E01** | `src/graph.mjs` | Parse versioned metadata ⇒ reject unknown schema
- [x] **E02** | `src/graph.mjs` | Check unique path IDs ⇒ duplicate rejected
- [x] **E03** | `src/graph.mjs` | Validate parent references ⇒ missing parent rejected
- [x] **E04** | `src/graph.mjs` | Reject parent cycles ⇒ A→B→A invalid as ancestry
- [x] **E05** | `src/graph.mjs` | Validate dependency DAG ⇒ missing or cyclic dependency rejected
- [x] **E06** | `src/graph.mjs` | Enforce single active full path ⇒ zero or multiple rejected
- [x] **E07** | `src/graph.mjs` | Bind native message once ⇒ conflicting ownership rejected
- [x] **E08** | `src/graph.mjs` | Render map in stable order ⇒ archived title only, evicted absent
- [x] **E09** | `src/snapshot.mjs` | Write initial revision exclusively ⇒ existing file never overwritten
- [x] **E10** | `src/snapshot.mjs` | Read scoped CURRENT revision ⇒ wrong session rejected
- [x] **E11** | `src/snapshot.mjs` | Copy flat note on explicit import ⇒ original bytes unchanged
