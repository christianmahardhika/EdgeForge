# B Native differential

[Dispatch rules](README.md) · [Design](../design/cmp.md) · [Benchmark](../bench/protocol.md)

- [x] **B01** | `bench/out/native.md` | Create synthetic A and B marker list ⇒ distinct detail and title markers
- [x] **B02** | `bench/observe.mjs` | Count only allowlisted marker hits ⇒ unlisted payload never logged
- [x] **B03** | `bench/observe.mjs` | Extract ordered call/result IDs ⇒ parallel calls remain distinguishable
- [x] **B04** | `bench/observe.mjs` | Read usage counters ⇒ missing usage stays null
- [x] **B05** | `bench/observe.mjs` | Bind test observer to loopback only ⇒ nonlocal bind rejected
- [x] **B06** | `bench/observe.mjs` | Relay to fixed approved local inference endpoint ⇒ request body digest unchanged; no secrets
- [x] **B07** | `bench/observe.mjs` | Pass streaming response incrementally ⇒ first chunk arrives before end
- [x] **B08** | `bench/out/native.md` | Compare direct vs observed native replay ⇒ same normalized envelope (unit-level proof in bench/observe.test.mjs; runtime equivalence folded into B16 gate)
- [ ] **B09** | `bench/out/native.md` | Capture N on short task ⇒ one current prompt, zero plugin markers
- [ ] **B10** | `bench/out/native.md` | Trigger N manual compaction ⇒ record actual summary and retained facts
- [ ] **B11** | `bench/out/native.md` | Cross N automatic threshold ⇒ record actual event or not exercised
- [ ] **B12** | `bench/out/native.md` | Capture unchanged L context without note ⇒ measure added system content
- [ ] **B13** | `bench/out/native.md` | Capture L with same synthetic note ⇒ measure duplicate fact counts
- [ ] **B14** | `bench/out/native.md` | Repeat manual compaction with L ⇒ compare summary ownership to N
- [ ] **B15** | `bench/out/native.md` | Read persisted A IDs after native return ⇒ record digest baseline
- [ ] **B16** | `bench/out/native.md` | Gate B: review observer equivalence ⇒ block live claims if not equivalent
