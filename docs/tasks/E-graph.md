# E Session graph

[Dispatch rules](README.md) · [Design](../design/cmp.md) · [Benchmark](../bench/protocol.md)

- [ ] **E01** | `src/graph.mjs` | Parse versioned metadata ⇒ reject unknown schema
- [ ] **E02** | `src/graph.mjs` | Check unique path IDs ⇒ duplicate rejected
- [ ] **E03** | `src/graph.mjs` | Validate parent references ⇒ missing parent rejected
- [ ] **E04** | `src/graph.mjs` | Reject parent cycles ⇒ A→B→A invalid as ancestry
- [ ] **E05** | `src/graph.mjs` | Validate dependency DAG ⇒ missing or cyclic dependency rejected
- [ ] **E06** | `src/graph.mjs` | Enforce single active full path ⇒ zero or multiple rejected
- [ ] **E07** | `src/graph.mjs` | Bind native message once ⇒ conflicting ownership rejected
- [ ] **E08** | `src/graph.mjs` | Render map in stable order ⇒ archived title only, evicted absent
- [ ] **E09** | `src/snapshot.mjs` | Write initial revision exclusively ⇒ existing file never overwritten
- [ ] **E10** | `src/snapshot.mjs` | Read scoped CURRENT revision ⇒ wrong session rejected
- [ ] **E11** | `src/snapshot.mjs` | Copy flat note on explicit import ⇒ original bytes unchanged
