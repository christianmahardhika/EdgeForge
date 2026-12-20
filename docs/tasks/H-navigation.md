# H Navigation and recovery

[Dispatch rules](README.md) · [Design](../design/cmp.md) · [Benchmark](../bench/protocol.md)

- [ ] **H01** | `src/snapshot.mjs` | Acquire exclusive writer lock ⇒ second writer blocked
- [ ] **H02** | `src/snapshot.mjs` | Reject stale expected revision ⇒ CURRENT unchanged
- [ ] **H03** | `src/snapshot.mjs` | Stage and flush next snapshot ⇒ reader still sees old state
- [ ] **H04** | `src/snapshot.mjs` | Validate staged snapshot ⇒ corruption prevents publish
- [ ] **H05** | `src/snapshot.mjs` | Replace pointer on same filesystem ⇒ reader sees only old or new
- [ ] **H06** | `src/snapshot.mjs` | Sync directory where supported ⇒ capability recorded, no false durability claim
- [ ] **H07** | `src/snapshot.mjs` | Release owned lock on error ⇒ foreign lock untouched
- [ ] **H08** | `src/snapshot.mjs` | Simulate crash before publication ⇒ previous revision opens
- [ ] **H09** | `src/snapshot.mjs` | Simulate crash after publication ⇒ new revision opens
- [ ] **H10** | `src/snapshot.mjs` | Refuse corrupt CURRENT ⇒ verified fallback offered without rewrite
- [x] **H11** | `src/navigate.mjs` | Create dependent child ⇒ parent linked
- [x] **H12** | `src/navigate.mjs` | Create independent branch ⇒ no inherited dependency
- [x] **H13** | `src/navigate.mjs` | Checkpoint outgoing before promoting target ⇒ never two full paths
- [x] **H14** | `src/navigate.mjs` | Return with three-hop promotion ⇒ fourth ancestor not promoted
- [x] **H15** | `src/navigate.mjs` | Load recent complete tail via public adapter ⇒ missing tail marked partial
- [x] **H16** | `src/navigate.mjs` | Search current session titles only ⇒ foreign path absent
- [x] **H17** | `src/navigate.mjs` | Reject switch during pending tool group ⇒ active path unchanged
- [ ] **H18** | `cli.mjs` | Expose branch via CLI ⇒ valid and invalid-ID cases covered
- [ ] **H19** | `cli.mjs` | Expose return via CLI ⇒ valid and invalid-ID cases covered
- [ ] **H20** | `cli.mjs` | Expose switch via CLI ⇒ valid and invalid-ID cases covered
- [ ] **H21** | `cli.mjs` | Expose checkpoint via CLI ⇒ valid and invalid-ID cases covered
- [ ] **H22** | `cli.mjs` | Expose load via CLI ⇒ valid and invalid-ID cases covered
- [ ] **H23** | `cli.mjs` | Expose search via CLI ⇒ valid and invalid-ID cases covered
- [ ] **H24** | `cli.mjs` | Expose restore via CLI ⇒ valid and invalid-ID cases covered
- [ ] **H25** | `index.mjs` | Bind explicit path switch at turn boundary ⇒ one committed revision observed
